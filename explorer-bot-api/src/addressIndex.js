import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { rpc } from "./rpc.js";

const CACHE_PATH = process.env.BOT_API_ADDR_CACHE ?? "/opt/explorer-bot-api/data/address-index.json";
const CACHE_VERSION = 2;
const SAT = 100_000_000;

/** @type {Map<string, { address: string, txs: Map<string, number> }>} */
const byScripthash = new Map();
let indexedThrough = -1;
let indexing = false;
let cacheLoaded = false;

export function scriptToScripthash(scriptHex) {
  const hash = crypto.createHash("sha256").update(Buffer.from(scriptHex, "hex")).digest();
  return Buffer.from(hash).reverse().toString("hex");
}

function addrFromScript(spk) {
  if (spk?.address?.startsWith("bz1")) return spk.address;
  const list = spk?.addresses ?? [];
  return list.find((a) => a.startsWith("bz1")) ?? null;
}

function noteOutput(spk, txid, height) {
  const address = addrFromScript(spk);
  const hex = spk?.hex;
  if (!address || !hex) return;
  const sh = scriptToScripthash(hex);
  let row = byScripthash.get(sh);
  if (!row) {
    row = { address, txs: new Map() };
    byScripthash.set(sh, row);
  }
  row.address = address;
  if (!row.txs.has(txid)) {
    row.txs.set(txid, height);
  }
}

function loadCache() {
  try {
    if (!fs.existsSync(CACHE_PATH)) return;
    const data = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
    if (data.version !== CACHE_VERSION) return;
    indexedThrough = data.indexedThrough ?? -1;
    for (const [sh, row] of Object.entries(data.scripthashes ?? {})) {
      byScripthash.set(sh, {
        address: row.address,
        txs: new Map(Object.entries(row.txs ?? {})),
      });
    }
  } catch {
    /* ignore corrupt cache */
  }
}

function saveCache() {
  const dir = path.dirname(CACHE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const scripthashes = {};
  for (const [sh, row] of byScripthash.entries()) {
    scripthashes[sh] = { address: row.address, txs: Object.fromEntries(row.txs) };
  }
  fs.writeFileSync(
    CACHE_PATH,
    JSON.stringify({ version: CACHE_VERSION, indexedThrough, scripthashes }, null, 0)
  );
}

async function indexBlock(height) {
  const hash = await rpc("getblockhash", [height]);
  const block = await rpc("getblock", [hash, 3]);
  for (const tx of block.tx ?? []) {
    const txid = tx.txid;
    const h = block.height;
    for (const vout of tx.vout ?? []) {
      noteOutput(vout.scriptPubKey, txid, h);
    }
    for (const vin of tx.vin ?? []) {
      if (vin.coinbase) continue;
      noteOutput(vin.prevout?.scriptPubKey, txid, h);
    }
  }
}

export async function ensureIndexedThrough(tip) {
  // Load the on-disk index once; re-reading the ~47 MB file on every request made
  // address pages slow and could roll the in-memory index back.
  if (!cacheLoaded) {
    loadCache();
    cacheLoaded = true;
  }
  if (indexing) return;
  if (indexedThrough >= tip) return;
  indexing = true;
  try {
    const start = indexedThrough < 0 ? 0 : indexedThrough + 1;
    for (let h = start; h <= tip; h++) {
      await indexBlock(h);
      indexedThrough = h;
      if (h % 100 === 0) saveCache();
    }
    saveCache();
  } finally {
    indexing = false;
  }
}

export async function getAddressStats(address) {
  const valid = await rpc("validateaddress", [address]);
  if (!valid?.isvalid) {
    throw new Error("invalid_address");
  }
  const tip = await rpc("getblockcount");
  await ensureIndexedThrough(tip);

  const sh = scriptToScripthash(valid.scriptPubKey);
  const row = byScripthash.get(sh);
  const scan = await rpc("scantxoutset", ["start", [`addr(${address})`]]);
  const balanceSat = Math.round((scan.total_amount ?? 0) * SAT);
  const txs = row ? [...row.txs.entries()] : [];
  txs.sort((a, b) => b[1] - a[1]);
  const last = txs[0];

  return {
    address,
    balanceSat,
    txCount: txs.length,
    lastTxid: last?.[0] ?? null,
    lastHeight: last?.[1] ?? null,
  };
}

export async function getScripthashHistory(scripthash) {
  const tip = await rpc("getblockcount");
  await ensureIndexedThrough(tip);
  const row = byScripthash.get(scripthash);
  if (!row) return [];
  return [...row.txs.entries()]
    .map(([tx_hash, height]) => ({ tx_hash, height }))
    .sort((a, b) => a.height - b.height);
}

export async function getScripthashBalance(scripthash) {
  const tip = await rpc("getblockcount");
  await ensureIndexedThrough(tip);
  const row = byScripthash.get(scripthash);
  if (!row) return { confirmed: 0, unconfirmed: 0 };
  const scan = await rpc("scantxoutset", ["start", [`addr(${row.address})`]]);
  const confirmed = Math.round((scan.total_amount ?? 0) * SAT);
  return { confirmed, unconfirmed: 0 };
}

export async function getConfirmedBlockhash(txid) {
  const tx = await rpc("getrawtransaction", [txid, true]);
  return tx.blockhash ?? null;
}

import express from "express";
import { rpc } from "./rpc.js";
import { getAddressStats } from "./addressIndex.js";
import { startElectrumServer } from "./electrumServer.js";

const app = express();
const port = Number(process.env.BOT_API_PORT ?? "3015");
const electrumPort = Number(process.env.BOT_ELECTRUM_PORT ?? "50001");

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

/** GET /address/:address */
app.get("/address/:address", async (req, res) => {
  try {
    const address = req.params.address;
    const valid = await rpc("validateaddress", [address]);
    if (!valid?.isvalid) {
      return res.status(400).json({ ok: false, error: "invalid_address", address });
    }
    const stats = await getAddressStats(address);
    res.json({
      ok: true,
      address: stats.address,
      balanceSat: stats.balanceSat,
      txCount: stats.txCount,
      lastTxid: stats.lastTxid,
      lastHeight: stats.lastHeight,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err.message ?? err) });
  }
});

/** GET /blocks/tip/height */
app.get("/blocks/tip/height", async (_req, res) => {
  try {
    const height = await rpc("getblockcount");
    res.json({ ok: true, height });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err.message ?? err) });
  }
});

/** GET /mining/hashrate */
app.get("/mining/hashrate", async (_req, res) => {
  try {
    const info = await rpc("getmininginfo");
    const hashrate = Math.round(Number(info.networkhashps ?? 0));
    res.json({ ok: true, hashrate, unit: "H/s" });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err.message ?? err) });
  }
});

/** GET /mining/difficulty */
app.get("/mining/difficulty", async (_req, res) => {
  try {
    const info = await rpc("getmininginfo");
    res.json({ ok: true, difficulty: Number(info.difficulty ?? 0) });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err.message ?? err) });
  }
});

/** GET /tx/:txid */
app.get("/tx/:txid", async (req, res) => {
  try {
    const txid = req.params.txid;
    const tx = await rpc("getrawtransaction", [txid, true]);
    let confirmations = 0;
    let blockHeight = null;
    if (tx.blockhash) {
      const header = await rpc("getblockheader", [tx.blockhash]);
      const tip = await rpc("getblockcount");
      blockHeight = header.height;
      confirmations = tip - header.height + 1;
    }
    res.json({
      ok: true,
      txid,
      confirmations,
      blockHeight,
      size: tx.size ?? null,
      vsize: tx.vsize ?? null,
      feeSat: null,
    });
  } catch (err) {
    res.status(404).json({ ok: false, error: String(err.message ?? err), txid: req.params.txid });
  }
});

/** GET /network/status */
app.get("/network/status", async (_req, res) => {
  try {
    const [chain, mining, mempool] = await Promise.all([
      rpc("getblockchaininfo"),
      rpc("getmininginfo"),
      rpc("getmempoolinfo"),
    ]);
    res.json({
      ok: true,
      height: chain.blocks,
      chain: chain.chain,
      difficulty: Number(mining.difficulty ?? 0),
      hashrate: Math.round(Number(mining.networkhashps ?? 0)),
      mempoolTx: mempool.size ?? 0,
      connections: chain.connections ?? null,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err.message ?? err) });
  }
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Block Zero explorer bot API on 127.0.0.1:${port}`);
});

startElectrumServer(electrumPort);

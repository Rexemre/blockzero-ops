#!/usr/bin/env python3
"""Builds the public data.json for the Block Zero community funds page (Development Fund + all funds in funds.json).
Reads only public chain data (own node + electrum index). Safe to run repeatedly."""
import json, os, socket, hashlib, time, base64, http.client, datetime, sys

ADDR = "bz1qmv7lyweytwy807f6yq78zfvhh5ye5y2y0x2gfl"
SPK = bytes.fromhex("0014db3df23b245b8877f93a203c712597bd099a1144")
ACTIVATION = 1500
RPC = ("127.0.0.1", 8211)
COOKIE = "/opt/bzero-mainnet/.cookie"
CACHE = "/var/lib/bloz-fund/cache.json"
MANIFEST = "/opt/bloz-fund/payments.json"
OUT = "/opt/sites/blockzero/community/fund/data.json"

def _ts(x): return datetime.datetime.fromtimestamp(x, datetime.timezone.utc)

auth = base64.b64encode(open(COOKIE).read().strip().encode()).decode()
conn = http.client.HTTPConnection(*RPC, timeout=60)

def rpc(method, *params):
    global conn
    body = json.dumps({"jsonrpc": "1.0", "id": 1, "method": method, "params": list(params)})
    for attempt in range(3):
        try:
            conn.request("POST", "/", body, {"Authorization": "Basic " + auth, "Content-Type": "application/json"})
            r = conn.getresponse(); data = json.loads(r.read())
            if data.get("error"): raise RuntimeError(data["error"])
            return data["result"]
        except (http.client.HTTPException, OSError):
            conn = http.client.HTTPConnection(*RPC, timeout=60)
    raise RuntimeError("rpc failed")

es = socket.create_connection(("127.0.0.1", 50001), timeout=60); ef = es.makefile()
def electrum(m, p):
    es.sendall((json.dumps({"id": 1, "method": m, "params": p}) + "\n").encode())
    return json.loads(ef.readline())["result"]

sh = hashlib.sha256(SPK).digest()[::-1].hex()
bal = electrum("blockchain.scripthash.get_balance", [sh])
hist = electrum("blockchain.scripthash.get_history", [sh])
tip = rpc("getblockcount")

os.makedirs(os.path.dirname(CACHE), exist_ok=True)
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
for e in hist:
    t = e["tx_hash"]
    if (t in cache and cache[t].get("t")) or e["height"] <= 0: continue
    tx = rpc("getrawtransaction", t, 2)
    cb = "coinbase" in tx["vin"][0]
    rec = round(sum(o["value"] for o in tx["vout"] if o["scriptPubKey"].get("address") == ADDR), 8)
    spent = 0.0
    if not cb:
        spent = round(sum(v["prevout"]["value"] for v in tx["vin"] if v["prevout"]["scriptPubKey"].get("address") == ADDR), 8)
    bt = tx.get("blocktime") or rpc("getblockheader", rpc("getblockhash", e["height"]))["time"]
    cache[t] = {"h": e["height"], "t": bt, "cb": cb, "rec": rec, "sp": spent}
json.dump(cache, open(CACHE + ".tmp", "w")); os.replace(CACHE + ".tmp", CACHE)

rows = sorted((cache[e["tx_hash"]] | {"id": e["tx_hash"]} for e in hist if e["height"] > 0), key=lambda r: (r["h"], r["id"]))
received = round(sum(r["rec"] for r in rows if r["cb"]), 8)
cb_blocks = sum(1 for r in rows if r["cb"])
balance = round(bal["confirmed"] / 1e8, 8)
net_out = round(received - balance, 8)
other_in = round(sum(r["rec"] for r in rows if not r["cb"]), 8)  # returns to the fund (non-coinbase)
out_rows = [r for r in rows if not r["cb"] and r["sp"] > 0]

# daily series: cumulative received (coinbase) and running balance
day = {}
run_rec = run_bal = 0.0
for r in rows:
    run_rec += r["rec"] if r["cb"] else 0
    run_bal += r["rec"] - r["sp"]
    d = _ts(r["t"]).strftime("%Y-%m-%d")
    day[d] = [round(run_rec, 4), round(run_bal, 4)]
series = [[d] + v for d, v in sorted(day.items())]
month = {}
for r in rows:
    if r["cb"]:
        m = _ts(r["t"]).strftime("%Y-%m")
        month[m] = round(month.get(m, 0) + r["rec"], 4)

# transfers from the Development Fund to another public fund (funds.json) are internal, not spending
fund_defs = json.load(open("/opt/bloz-fund/funds.json"))
own = {}
for f in fund_defs:
    if f.get("chain"): continue  # other chains: not a native address
    for a in [f["address"]] + f.get("internal_addresses", []):
        own[a] = f
def internal_of(r):
    """{fund id: amount} sent from the Development Fund to other funds in this tx (cached per txid)."""
    if "int" not in r:
        tx = rpc("getrawtransaction", r["id"], 2)
        it = {}
        for o in tx["vout"]:
            f = own.get(o["scriptPubKey"].get("address"))
            if f and f["id"] != "dev":
                it[f["id"]] = round(it.get(f["id"], 0) + o["value"], 8)
        cache[r["id"]]["int"] = r["int"] = it
    return r["int"]
# curated, individually verified payments (amount/date always read from the chain)
payments = []
manifest = json.load(open(MANIFEST))
verified_out = 0.0
for p in manifest["payments"]:
    tx = rpc("getrawtransaction", p["txid"], 2)
    spent = sum(v["prevout"]["value"] for v in tx["vin"] if v["prevout"]["scriptPubKey"].get("address") == ADDR)
    to = next((o for o in tx["vout"] if o["scriptPubKey"].get("address") == p["to_address"]), None)
    if spent <= 0 or not to or "blocktime" not in tx:
        print("NOT VERIFIED, skipped:", p["txid"], file=sys.stderr); continue
    payments.append({"date": _ts(tx["blocktime"]).strftime("%Y-%m-%d"),
                     "amount": to["value"], "category": p["category"], "purpose": p["purpose"], "note": p.get("note", ""),
                     "txid": p["txid"], "confirmations": tx.get("confirmations", 0)}
                    | ({"usd_rate": p["usd_rate"], "usd": round(to["value"] * p["usd_rate"], 2)} if p.get("usd_rate") else {}))
    verified_out += to["value"]
payments.sort(key=lambda x: x["date"], reverse=True)
verified_out = round(verified_out, 8)
paid_ids = {p["txid"] for p in payments}
# documented payments that went to another fund (e.g. the projects treasury) count once, as a payment
internal_out = round(sum(sum(internal_of(r).values()) for r in out_rows if r["id"] not in paid_ids), 8)
json.dump(cache, open(CACHE + ".tmp", "w")); os.replace(CACHE + ".tmp", CACHE)
covered = {p["txid"] for p in manifest["payments"]} | {t for n in manifest.get("notes", []) for t in n["txids"]} \
    | {r["id"] for r in out_rows if internal_of(r)}

# ---- all public funds (balances read live from the chain) ----
def history_of(addr):
    """Daily running balance of one address: [[date, balance], ...] (all confirmed history)."""
    spk = rpc("validateaddress", addr)["scriptPubKey"]
    h = hashlib.sha256(bytes.fromhex(spk)).digest()[::-1].hex()
    hs = sorted((e for e in electrum("blockchain.scripthash.get_history", [h]) if e["height"] > 0), key=lambda e: e["height"])
    run, day = 0.0, {}
    for e in hs:
        tx = rpc("getrawtransaction", e["tx_hash"], 2)
        run += sum(o["value"] for o in tx["vout"] if o["scriptPubKey"].get("address") == addr)
        run -= sum(v["prevout"]["value"] for v in tx["vin"] if "prevout" in v and v["prevout"]["scriptPubKey"].get("address") == addr)
        day[_ts(tx["blocktime"]).strftime("%Y-%m-%d")] = round(run, 4)
    return [[d, b] for d, b in sorted(day.items())]

def movements_of(addr, limit=6):
    spk = rpc("validateaddress", addr)["scriptPubKey"]
    h = hashlib.sha256(bytes.fromhex(spk)).digest()[::-1].hex()
    b = electrum("blockchain.scripthash.get_balance", [h])
    hs = [e for e in electrum("blockchain.scripthash.get_history", [h]) if e["height"] > 0]
    mv = []
    for e in sorted(hs, key=lambda e: e["height"])[-limit:]:
        tx = rpc("getrawtransaction", e["tx_hash"], 2)
        rec = sum(o["value"] for o in tx["vout"] if o["scriptPubKey"].get("address") == addr)
        sp = sum(v["prevout"]["value"] for v in tx["vin"] if "prevout" in v and v["prevout"]["scriptPubKey"].get("address") == addr)
        net = round(rec - sp, 8)
        mv.append({"date": _ts(tx["blocktime"]).strftime("%Y-%m-%d"), "dir": "in" if net >= 0 else "out", "amount": abs(net), "txid": e["tx_hash"]})
    return round((b["confirmed"] + b["unconfirmed"]) / 1e8, 8), mv[::-1]

def _evm_call(f, to, data):
    import urllib.request
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_call", "params": [{"to": to, "data": data}, "latest"]}).encode()
    rq = urllib.request.Request(f["rpc"], body, {"Content-Type": "application/json", "User-Agent": "bloz-fund/1"})
    return int(json.load(urllib.request.urlopen(rq, timeout=20))["result"], 16) / 10 ** f["decimals"]

def evm_token_balance(f):
    """wBLOZ held by a contract on an EVM chain (public RPC, read-only eth_call balanceOf)."""
    return _evm_call(f, f["token"], "0x70a08231" + f["address"][2:].lower().rjust(64, "0"))

def staking_pot(f):
    """Staking contract: unpaid pot = undistributed(), same function as the staking page. balanceOf also holds
    the stakers' locked principal (totalStaked) and accrued rewards (rewardReserved), so it is not the pot."""
    return {"balance": _evm_call(f, f["address"], "0xeb72c8d8"),
            "locked": _evm_call(f, f["address"], "0x817b1cd2"),
            "accrued": _evm_call(f, f["address"], "0x654f0ece"),
            "contract_balance": evm_token_balance(f)}

def bridge_reserve():
    try:
        ba = base64.b64encode(open("/opt/bzero-bridge/.cookie").read().strip().encode()).decode()
        c = http.client.HTTPConnection("127.0.0.1", 8334, timeout=30)
        c.request("POST", "/", json.dumps({"id": 1, "method": "getbalances", "params": []}), {"Authorization": "Basic " + ba})
        bal = json.loads(c.getresponse().read())["result"]["mine"]["trusted"]
        import urllib.request
        st = json.load(urllib.request.urlopen("https://bridge.bloz.org/api/status", timeout=20))
        return {"reserve": bal, "wbloz_supply": float(st["wBLOZSupply"]), "backed": bal >= float(st["wBLOZSupply"])}
    except Exception as ex:
        print("bridge reserve skipped:", ex, file=sys.stderr); return None

names = {f["id"]: f["name"] for f in fund_defs}
allocations_pre = [{"amount": amt} for r in out_rows if r["id"] not in paid_ids for fid, amt in internal_of(r).items() if fid in ("growth", "community")]
funds = []
for f in fund_defs:
    if f["id"] == "dev":
        mv = []
        for r in sorted(out_rows, key=lambda r: (r["h"], r["id"]))[-6:][::-1]:
            pm = next((x for x in payments if x["txid"] == r["id"]), None)
            it = {} if pm else internal_of(r)
            if pm:
                lab, amt = pm["category"], pm["amount"]
            elif it:
                lab, amt = "Transfer to " + " + ".join(names[k] for k in it), round(sum(it.values()), 8)
            else:
                lab = next((n["label"] for n in manifest.get("notes", []) if r["id"] in n["txids"] and n.get("label")), "Purpose being documented")
                amt = round(r["sp"] - r["rec"], 8)
            mv.append({"date": _ts(r["t"]).strftime("%Y-%m-%d"), "dir": "out", "txid": r["id"], "amount": amt, "label": lab,
                       "internal": bool(it)})
        bal_f, hist_f = balance, [[s[0], s[2]] for s in series]
        extra = {"received": received, "paid_out": verified_out, "moved_out": round(sum(a["amount"] for a in allocations_pre), 8)}
    elif f.get("chain") == "bsc":
        try:
            extra = staking_pot(f); bal_f = extra.pop("balance")
        except Exception as ex:
            print("staking pot balance skipped:", ex, file=sys.stderr); bal_f, extra = None, {}
        mv, hist_f = [], []
        for h in f.get("topup_txs", []):  # reward-pot top-ups: wBLOZ Transfer into the contract, read from the receipt
            try:
                import urllib.request
                def _r(m, pr):
                    rq = urllib.request.Request(f["rpc"], json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": pr}).encode(), {"Content-Type": "application/json", "User-Agent": "bloz-fund/1"})
                    return json.load(urllib.request.urlopen(rq, timeout=20))["result"]
                rc = _r("eth_getTransactionReceipt", [h])
                lg = next(l for l in rc["logs"] if l["address"].lower() == f["token"].lower() and len(l["topics"]) == 3 and l["topics"][2][-40:].lower() == f["address"][2:].lower())
                blk = _r("eth_getBlockByNumber", [rc["blockNumber"], False])
                mv.append({"date": _ts(int(blk["timestamp"], 16)).strftime("%Y-%m-%d"), "dir": "in", "txid": h,
                           "amount": int(lg["data"], 16) / 10 ** f["decimals"], "label": "Reward pot top-up", "internal": False})
            except Exception as ex:
                print("staking top-up skipped:", h, ex, file=sys.stderr)
        mv.sort(key=lambda m: m["date"], reverse=True)
    else:
        bal_f, mv = movements_of(f["address"])
        hist_f, extra = history_of(f["address"]), {}
        for m in mv:
            if m["dir"] == "in":
                srcs = {v.get("prevout", {}).get("scriptPubKey", {}).get("address") for v in rpc("getrawtransaction", m["txid"], 2)["vin"]}
                frm = [own[a]["name"] for a in srcs if a in own and own[a]["id"] != f["id"]]
                if frm:
                    m["label"], m["internal"] = "Transfer from " + " + ".join(sorted(set(frm))), True
    # a fund without any coins or history yet is shown as prepared, as soon as it is funded it is active
    status = f.get("status", "active")
    if status == "active" and not bal_f and not mv and not f.get("chain"):
        status = "prepared"
    funds.append(dict({k: v for k, v in f.items() if k not in ("internal_addresses", "rpc")}, status=status, balance=bal_f,
                      movements=mv, history=hist_f, **extra))

# allocations: Development Fund -> Growth / Community (one entry per fund per transaction), newest first
allocations = []
for r in sorted(out_rows, key=lambda r: (r["h"], r["id"]), reverse=True):
    if r["id"] in paid_ids: continue
    for fid, amt in internal_of(r).items():
        if fid in ("growth", "community"):
            allocations.append({"date": _ts(r["t"]).strftime("%Y-%m-%d"), "fund": fid, "amount": amt, "txid": r["id"]})
RULE = "/opt/bloz-fund/allocation_rule.json"
rule = json.load(open(RULE)) if os.path.exists(RULE) else {"mode": "discretionary", "quota": None}

data = {
    "allocations": allocations, "allocation_rule": rule,
    "updated": int(time.time()), "tip": tip, "address": ADDR,
    "activation_height": ACTIVATION, "balance": balance, "received": received,
    "contributing_blocks": cb_blocks, "net_out": net_out, "returns_in": other_in,
    "outgoing_txs": len(out_rows),
    "verified_paid": verified_out, "verified_usd": round(sum(x.get("usd", 0) for x in payments), 2),
    "rate_note": manifest.get("rate_note"), "verified_count": len(payments),
    "internal_out": internal_out,
    "pending_amount": round(sum(r["sp"] - r["rec"] for r in out_rows if r["id"] not in covered), 4),  # only undocumented txs (notes count as documented)
    "pending_txs": len([r for r in out_rows if r["id"] not in covered]),
    "funds": funds, "bridge": bridge_reserve(), "series": series, "months": sorted(month.items()), "payments": payments,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(data, open(OUT + ".tmp", "w"), separators=(",", ":")); os.replace(OUT + ".tmp", OUT)
print("ok", balance, received, net_out, verified_out, len(payments), len(out_rows))

#!/bin/sh
# Daily: refresh data.json and append a history line (date, tip, balance, received) to history.jsonl
/usr/bin/python3 /opt/bloz-fund/update.py || exit 1
/usr/bin/python3 - <<'PY'
import json, time
d = json.load(open("/opt/sites/blockzero/community/fund/data.json"))
line = {"date": time.strftime("%Y-%m-%d", time.gmtime()), "ts": d["updated"], "tip": d["tip"],
        "balance": d["balance"], "received": d["received"], "net_out": d["net_out"],
        "funds": {f["id"]: f["balance"] for f in d.get("funds", [])}}
open("/opt/bloz-fund/history.jsonl", "a").write(json.dumps(line) + "\n")
PY

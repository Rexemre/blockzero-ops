#!/usr/bin/env python3
"""Serves the fund data.json instantly (stale-while-revalidate): when older than TTL (10 min) it starts update.py
in a background thread and still answers with the current file, so a page view never waits for the chain scan.
Listens on 127.0.0.1:18095 (Caddy proxies /community/fund/data.json). Only one refresh runs at a time."""
import http.server, os, subprocess, threading, time
OUT = "/opt/sites/blockzero/community/fund/data.json"
TTL = 600
lock = threading.Lock()

def age():
    try: return time.time() - os.path.getmtime(OUT)
    except OSError: return None

def refresh():
    try:
        subprocess.run(["/usr/bin/python3", "/opt/bloz-fund/update.py"], timeout=120, check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass  # keep serving the last good file
    finally:
        lock.release()

def kick():
    a = age()
    if a is not None and a < TTL: return
    if lock.acquire(blocking=False):
        threading.Thread(target=refresh, daemon=True).start()

class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] != "/community/fund/data.json":
            self.send_error(404); return
        kick()
        if age() is None:  # first run ever: wait briefly for the initial file
            for _ in range(60):
                time.sleep(1)
                if age() is not None: break
        try: body = open(OUT, "rb").read()
        except OSError: self.send_error(503); return
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers(); self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("127.0.0.1", 18095), H).serve_forever()

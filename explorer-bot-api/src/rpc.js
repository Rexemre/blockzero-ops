import fs from "node:fs";
import http from "node:http";

const host = process.env.BLOZ_RPC_HOST ?? "127.0.0.1";
const port = Number(process.env.BLOZ_RPC_PORT ?? "8211");
const cookiePath = process.env.BLOZ_RPC_COOKIE ?? "";
const rpcUser = process.env.BLOZ_RPC_USER ?? "";
const rpcPass = process.env.BLOZ_RPC_PASS ?? "";

let authHeader = "";
if (cookiePath && fs.existsSync(cookiePath)) {
  const raw = fs.readFileSync(cookiePath, "utf8").trim();
  authHeader = "Basic " + Buffer.from(raw.replace(":", ":")).toString("base64");
} else if (rpcUser && rpcPass) {
  authHeader = "Basic " + Buffer.from(`${rpcUser}:${rpcPass}`).toString("base64");
}

export async function rpc(method, params = []) {
  const body = JSON.stringify({ jsonrpc: "1.0", id: "bot-api", method, params });
  const res = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host,
        port,
        method: "POST",
        path: "/",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (r) => {
        const chunks = [];
        r.on("data", (c) => chunks.push(c));
        r.on("end", () => resolve({ status: r.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });

  if (res.status !== 200) {
    throw new Error(`RPC HTTP ${res.status}: ${res.text.slice(0, 200)}`);
  }
  const json = JSON.parse(res.text);
  if (json.error) {
    throw new Error(json.error.message ?? JSON.stringify(json.error));
  }
  return json.result;
}

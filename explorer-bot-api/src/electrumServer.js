import net from "node:net";
import {
  getConfirmedBlockhash,
  getScripthashBalance,
  getScripthashHistory,
} from "./addressIndex.js";

const BANNER = "Block Zero electrum index (address history for explorer.bloz.org)";

export function startElectrumServer(port) {
  const server = net.createServer((socket) => {
    let buf = "";
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        // Error replies must carry the request id: electrum-client throws (and used to
        // crash the explorer) on a response it cannot match to a pending request.
        let reqId = null;
        try {
          reqId = JSON.parse(line).id ?? null;
        } catch {
          continue;
        }
        handleLine(line, socket).catch((err) => {
          if (reqId === null || socket.destroyed) return;
          socket.write(
            JSON.stringify({
              jsonrpc: "2.0",
              error: { code: 1, message: String(err.message ?? err) },
              id: reqId,
            }) + "\n"
          );
        });
      }
    });
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`Block Zero electrum index on 127.0.0.1:${port}`);
  });
  return server;
}

async function handleLine(line, socket) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const { method, params = [], id } = msg;
  let result;

  switch (method) {
    case "server.version":
      result = [[BANNER], "1.4"];
      break;
    case "server.ping":
      result = null;
      break;
    case "server.banner":
      result = BANNER;
      break;
    case "blockchain.scripthash.get_history":
      result = await getScripthashHistory(params[0]);
      break;
    case "blockchain.scripthash.get_balance":
      result = await getScripthashBalance(params[0]);
      break;
    case "blockchain.transaction.get_confirmed_blockhash":
      result = await getConfirmedBlockhash(params[0]);
      break;
    default:
      socket.write(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32601, message: `Method not found: ${method}` },
          id,
        }) + "\n"
      );
      return;
  }

  if (!socket.destroyed) socket.write(JSON.stringify({ jsonrpc: "2.0", result, id }) + "\n");
}

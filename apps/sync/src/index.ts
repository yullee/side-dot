import http from "node:http";
import { WebSocketServer } from "ws";
import { getSecret } from "./auth.ts";
import { handleConnection } from "./rooms.ts";
import { flushAll } from "./persistence.ts";

const PORT = Number(process.env.PORT ?? 1234);
const HOST = process.env.HOST ?? "127.0.0.1";
const MAX_PAYLOAD = 10 * 1024 * 1024; // 10 MB, down from the 100 MB default

// Throw at startup if SYNC_TOKEN_SECRET is missing
getSecret();

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("ok");
});

const wss = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD });

wss.on("connection", (conn, req) => {
  handleConnection(conn, req);
});

server.listen(PORT, HOST, () => {
  console.log(`sync server listening on: ${HOST}:${PORT}`);
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) {
    console.log(`[shutdown] ${signal} again, forcing exit`);
    process.exit(1);
  }
  shuttingDown = true;

  wss.close();
  server.close();

  console.log(`[shutdown] ${signal} flushing`);
  await flushAll();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

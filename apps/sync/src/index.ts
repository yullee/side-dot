import http from "node:http";
import { WebSocketServer } from "ws";

import { getPool } from "@side-dot/db";
import { assertAllowlisted } from "@side-dot/shared/allowlist";

import { handleApi } from "./api.ts";
import { getSecret } from "./auth.ts";
import { flushAll } from "./persistence.ts";
import { handleConnection } from "./rooms.ts";
import { getWebhookSecret, handleWebhook } from "./webhook.ts";
import { getWebOrigin } from "./webOrigin.ts";

const PORT = Number(process.env.PORT ?? 1234);
const HOST = process.env.HOST ?? "127.0.0.1";
const MAX_PAYLOAD = 10 * 1024 * 1024; // 10 MB, down from the 100 MB default
const HEALTH_TIMEOUT_MS = 2000;

// Throw at startup if a required variable is missing
getSecret();
getWebOrigin();
getWebhookSecret();
assertAllowlisted();

async function isDatabaseUp(): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), HEALTH_TIMEOUT_MS);
  });
  try {
    await Promise.race([getPool().query("SELECT 1"), timeout]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/webhooks/linear") {
    await handleWebhook(req, res);
    return;
  }
  if (req.url !== "/healthz") {
    await handleApi(req, res);
    return;
  }
  const healthy = !shuttingDown && (await isDatabaseUp());
  res.writeHead(healthy ? 200 : 503, { "Content-Type": "text/plain" });
  res.end(healthy ? "ok" : "unavailable");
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

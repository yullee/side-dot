import type { IncomingMessage, ServerResponse } from "node:http";

import { UUID } from "@side-dot/shared";

import { authorize } from "./auth.ts";
import { handleDiff } from "./diff.ts";
import { handleReview } from "./review.ts";
import { handleUnlink } from "./unlink.ts";

export type ApiRequest = {
  documentId: string;
  issueId: string;
  userId: string;
  body: unknown; // Parsed JSON, or undefined
};

export type ApiResponse = { status: number; body: unknown };

export type ApiHandler = (request: ApiRequest) => Promise<ApiResponse>;

// /documents/:documentId/issues/:issueId/:action
const MAX_BODY_BYTES = 16 * 1024; // 16 KB

const ROUTE = /^\/documents\/([^/]+)\/issues\/([^/]+)\/([a-z]+)$/;

// Keyed by "METHOD action"
const routes = new Map<string, ApiHandler>([
  ["GET diff", handleDiff],
  ["POST review", handleReview],
  ["POST unlink", handleUnlink],
]);

export function getWebOrigin(): string {
  const origin = process.env.WEB_ORIGIN;
  if (!origin) throw new Error("WEB_ORIGIN must be set");
  return origin;
}

function send(res: ServerResponse, { status, body }: ApiResponse) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return undefined;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

async function respond(req: IncomingMessage): Promise<ApiResponse> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const match = ROUTE.exec(url.pathname);
  if (!match || !UUID.test(match[1]) || !UUID.test(match[2])) {
    return { status: 404, body: { error: "not_found" } };
  }
  const [, documentId, issueId, action] = match.map((part) =>
    part.toLowerCase(),
  );

  const access = await authorize(documentId, readBearer(req));
  if (!access.ok) {
    return access.reason === "not_found"
      ? { status: 404, body: { error: "not_found" } }
      : { status: 401, body: { error: "unauthorized" } };
  }

  const handler = routes.get(`${req.method} ${action}`);
  if (!handler) return { status: 404, body: { error: "not_found" } };
  const body = req.method === "POST" ? await readJson(req) : undefined;
  return handler({ documentId, issueId, userId: access.userId, body });
}

export async function handleApi(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", getWebOrigin());
  res.setHeader("Vary", "Origin");

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Methods": "GET, POST",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "600",
    });
    res.end();
    return;
  }

  try {
    send(res, await respond(req));
  } catch (err) {
    console.error(`[api] ${req.method} ${req.url} failed`, err);
    send(res, { status: 500, body: { error: "internal" } });
  }
}

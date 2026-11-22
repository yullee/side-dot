// Linear webhooks: https://linear.app/developers/webhooks

import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { roomsWithIssue } from "./issues.ts";
import { getRoomIssues } from "./rooms.ts";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_AGE_MS = 60_000; // 1 minute
const BATCH_MS = 500;

const pending = new Map<string, NodeJS.Timeout>();

export type IssueEvent = { action: string; issueId: string };

type Verification =
  | { ok: true; event: IssueEvent }
  | { ok: false; status: number; reason: string };

type Payload = {
  action: string;
  type: string;
  organizationId: string;
  webhookTimestamp: number;
  data: { id: string };
};

export function getWebhookSecret(): string {
  const secret = process.env.LINEAR_WEBHOOK_SECRET;
  if (!secret) throw new Error("LINEAR_WEBHOOK_SECRET must be set");
  return secret;
}

function isAllowedOrg(organizationId: string): boolean {
  const ids = (process.env.ALLOWED_ORG_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.includes(organizationId);
}

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function isSigned(body: Buffer, signature: unknown): boolean {
  if (typeof signature !== "string") return false;
  const expected = createHmac("sha256", getWebhookSecret())
    .update(body)
    .digest();
  const actual = Buffer.from(signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function parse(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return undefined;
  }
}

function isPayload(body: unknown): body is Payload {
  if (typeof body !== "object" || body === null) return false;
  const { action, type, organizationId, webhookTimestamp, data } =
    body as Record<string, unknown>;
  return (
    typeof action === "string" &&
    typeof type === "string" &&
    typeof organizationId === "string" &&
    typeof webhookTimestamp === "number" &&
    typeof data === "object" &&
    data !== null &&
    typeof (data as Record<string, unknown>).id === "string"
  );
}

async function verify(req: IncomingMessage): Promise<Verification> {
  const body = await readBody(req);
  if (!body) return { ok: false, status: 413, reason: "too_large" };
  if (!isSigned(body, req.headers["linear-signature"])) {
    return { ok: false, status: 401, reason: "bad_signature" };
  }

  const payload = parse(body);
  if (!isPayload(payload)) {
    return { ok: false, status: 200, reason: "bad_payload" };
  }
  if (Math.abs(Date.now() - payload.webhookTimestamp) > MAX_AGE_MS) {
    return { ok: false, status: 401, reason: "stale" };
  }
  if (!isAllowedOrg(payload.organizationId)) {
    return { ok: false, status: 200, reason: "other_org" };
  }
  if (payload.type !== "Issue") {
    return { ok: false, status: 200, reason: "not_issue" };
  }
  return {
    ok: true,
    event: { action: payload.action, issueId: payload.data.id },
  };
}

function apply(issueId: string, action: string) {
  for (const documentId of roomsWithIssue(issueId)) {
    const issues = getRoomIssues(documentId);
    if (!issues) continue;
    if (action === "remove") {
      issues.markRemoved(issueId);
      continue;
    }
    issues.refetch(issueId).catch((err) => {
      console.error(`[webhook] room=${documentId} refetch failed`, err);
    });
  }
}

function schedule({ action, issueId }: IssueEvent) {
  const id = issueId.toLowerCase();
  clearTimeout(pending.get(id));
  pending.set(
    id,
    setTimeout(() => {
      pending.delete(id);
      apply(id, action);
    }, BATCH_MS),
  );
}

export async function handleWebhook(req: IncomingMessage, res: ServerResponse) {
  let verification: Verification;
  try {
    verification = await verify(req);
  } catch (err) {
    console.error("[webhook] read failed", err);
    verification = { ok: false, status: 500, reason: "internal" };
  }

  res.writeHead(verification.ok ? 200 : verification.status).end();

  if (!verification.ok) {
    console.warn(`[webhook] ${verification.status} ${verification.reason}`);
    return;
  }
  const { action, issueId } = verification.event;
  console.log(`[webhook] verified ${action} issue=${issueId}`);
  schedule(verification.event);
}

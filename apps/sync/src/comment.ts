import type * as Y from "yjs";

import { getValidAccessToken, hasScope } from "@side-dot/db/tokens";
import {
  FRAGMENT_NAME,
  type DriftEntry,
  type DriftKind,
} from "@side-dot/shared";
import { extractLinkedText } from "@side-dot/shared/linked-text";

import type { ApiHandler, ApiResponse } from "./api.ts";
import type { RoomIssues } from "./issues.ts";
import { fetchCommentCreate } from "./linear.ts";
import { getRoomDoc, getRoomIssues } from "./rooms.ts";
import { extractTitle } from "./title.ts";
import { getWebOrigin } from "./webOrigin.ts";

const COMMENT_SCOPE = "comments:create";
const COMMENTABLE_KINDS: readonly DriftKind[] = [
  "spec_changed",
  "both_changed",
  "text_deleted",
];
const MAX_QUOTE_LENGTH = 800;

// Keyed by "documentId:issueId" to prevent posting twice
const commenting = new Set<string>();

function isCommentRequest(body: unknown): body is DriftEntry {
  if (typeof body !== "object" || body === null) return false;
  const { kind, at } = body as Record<string, unknown>;
  return (
    COMMENTABLE_KINDS.includes(kind as DriftKind) && typeof at === "string"
  );
}

// Every line gets "> ", so lines starting with "#" or "-" stay in the quote
function quote(text: string): { text: string; truncated: boolean } {
  const truncated = text.length > MAX_QUOTE_LENGTH;
  const shown = truncated
    ? `${text.slice(0, MAX_QUOTE_LENGTH).trimEnd()}…`
    : text;
  const lines = shown.split("\n").map((line) => `> ${line}`);
  return { text: lines.join("\n"), truncated };
}

function toCommentBody(
  kind: DriftKind,
  title: string,
  url: string,
  baseline: string,
  current: string,
): string {
  const link = `[${title.replace(/[[\]]/g, "\\$&")}](${url})`;
  const before = quote(baseline);
  if (kind === "text_deleted") {
    const parts = [`Removed from spec in ${link}`, before.text];
    if (before.truncated) parts.push(`Full text in ${link}`);
    return parts.join("\n\n");
  }
  const now = quote(current);
  const parts = [
    `Spec updated in ${link}`,
    "**Before**",
    before.text,
    "**Now**",
    now.text,
  ];
  if (before.truncated || now.truncated) parts.push(`Full text in ${link}`);
  return parts.join("\n\n");
}

async function retryOnce(label: string, write: () => Promise<void>) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await write();
      return;
    } catch (err) {
      console.error(`[comment] ${label} attempt ${attempt} failed`, err);
    }
  }
}

export const handleComment: ApiHandler = async ({
  documentId,
  issueId,
  userId,
  body,
}) => {
  if (!isCommentRequest(body)) {
    return { status: 400, body: { error: "invalid_request" } };
  }
  const issues = getRoomIssues(documentId);
  const doc = getRoomDoc(documentId);
  if (!issues || !doc) return { status: 404, body: { error: "not_found" } };

  const key = `${documentId}:${issueId}`;
  if (commenting.has(key)) {
    return { status: 409, body: { error: "in_progress" } };
  }
  commenting.add(key);
  try {
    return await postComment(documentId, issueId, userId, body, issues, doc);
  } finally {
    commenting.delete(key);
  }
};

async function postComment(
  documentId: string,
  issueId: string,
  userId: string,
  seen: DriftEntry,
  issues: RoomIssues,
  doc: Y.Doc,
): Promise<ApiResponse> {
  const { drifts } = issues;
  const check = drifts.compareDrift(issueId, "spec", seen);
  if (check === "none") return { status: 200, body: { ok: true } };
  if (check === "changed") {
    return { status: 409, body: { error: "drift_changed" } };
  }

  const token = await getValidAccessToken(userId);
  if (!token.ok) {
    return token.reason === "refresh_failed"
      ? { status: 502, body: { error: "linear_error" } }
      : { status: 403, body: { error: "reauth_required" } };
  }
  if (!hasScope(token.scope, COMMENT_SCOPE)) {
    return { status: 403, body: { error: "missing_scope" } };
  }

  const diff = await drifts.getDiff(issueId);
  if (!diff?.spec) return { status: 409, body: { error: "drift_changed" } };
  const fragment = doc.getXmlFragment(FRAGMENT_NAME);
  const current = extractLinkedText(fragment, issueId).get(issueId) ?? "";
  const url = `${getWebOrigin()}/docs/${documentId}`;
  const text = toCommentBody(
    seen.kind,
    extractTitle(doc),
    url,
    diff.spec.baseline,
    current,
  );

  if (!(await fetchCommentCreate(token.token, issueId, text))) {
    return { status: 502, body: { error: "linear_error" } };
  }

  if (seen.kind === "text_deleted") {
    await retryOnce("unlink", () => issues.unlink(issueId));
  } else {
    await retryOnce("spec baseline", () =>
      drifts.setSpecBaseline(issueId, current),
    );
  }
  return { status: 200, body: { ok: true } };
}

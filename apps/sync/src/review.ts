import type { DriftKind, ReviewRequest } from "@side-dot/shared";

import type { ApiHandler } from "./api.ts";
import { checkIssueAccess } from "./issueAccess.ts";
import { getRoomIssues } from "./rooms.ts";

const KINDS: readonly DriftKind[] = [
  "spec_changed",
  "issue_changed",
  "both_changed",
  "text_deleted",
];

function isReviewRequest(body: unknown): body is ReviewRequest {
  if (typeof body !== "object" || body === null) return false;
  const { side, kind, at, issueUpdatedAt } = body as Record<string, unknown>;
  return (
    (side === "spec" ||
      (side === "issue" && typeof issueUpdatedAt === "string")) &&
    KINDS.includes(kind as DriftKind) &&
    typeof at === "string"
  );
}

export const handleReview: ApiHandler = async ({
  documentId,
  issueId,
  userId,
  body,
}) => {
  if (!isReviewRequest(body)) {
    return { status: 400, body: { error: "invalid_request" } };
  }
  const drifts = getRoomIssues(documentId)?.drifts;
  if (!drifts) return { status: 404, body: { error: "not_found" } };

  if (body.side === "issue") {
    const access = await checkIssueAccess(userId, issueId);
    if (access === "no_access") {
      return { status: 403, body: { error: "no_access" } };
    }
    if (access === "linear_error") {
      return { status: 502, body: { error: "linear_error" } };
    }
  }

  const result = await drifts.review(issueId, body);
  if (result === "drift_changed") {
    return { status: 409, body: { error: "drift_changed" } };
  }
  if (result === "invalid_side") {
    return { status: 400, body: { error: "invalid_side" } };
  }
  return { status: 200, body: { ok: true } };
};

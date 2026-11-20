import type { ApiHandler } from "./api.ts";
import { checkIssueAccess } from "./issueAccess.ts";
import { getRoomIssues } from "./rooms.ts";

// The issue side is returned only if the user's own Linear token can read it
export const handleDiff: ApiHandler = async ({
  documentId,
  issueId,
  userId,
}) => {
  const diff = await getRoomIssues(documentId)?.drifts.getDiff(issueId);
  if (!diff) return { status: 404, body: { error: "not_found" } };
  if (!diff.issue) return { status: 200, body: diff };

  const access = await checkIssueAccess(userId, issueId);
  if (access === "ok") return { status: 200, body: diff };
  const { issue: _, issueUpdatedAt: __, ...rest } = diff;
  return { status: 200, body: { ...rest, issueUnavailable: access } };
};

import { deleteDocumentIssue } from "@side-dot/db";

import type { ApiHandler } from "./api.ts";
import { getRoomIssues } from "./rooms.ts";

export const handleUnlink: ApiHandler = async ({ documentId, issueId }) => {
  const issues = getRoomIssues(documentId);
  if (issues) await issues.unlink(issueId);
  else await deleteDocumentIssue(documentId, issueId);
  return { status: 200, body: { ok: true } };
};

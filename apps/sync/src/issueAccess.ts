import { getValidAccessToken } from "@side-dot/db/tokens";

import { fetchIssues } from "./linear.ts";

export type IssueAccess = "ok" | "no_access" | "linear_error";

const CACHE_MS = 60_000; // 1 minute
const cache = new Map<string, { access: IssueAccess; expiresAt: number }>();

async function fetchAccess(
  userId: string,
  issueId: string,
): Promise<IssueAccess> {
  const token = await getValidAccessToken(userId);
  if (!token.ok) return "linear_error";
  const issues = await fetchIssues(token.token, [issueId]);
  if (!issues) return "linear_error";
  return issues.some((issue) => issue.id === issueId) ? "ok" : "no_access";
}

// Returns whether the user's Linear token can read the issue. Errors aren't cached.
export async function checkIssueAccess(
  userId: string,
  issueId: string,
): Promise<IssueAccess> {
  const key = `${userId}:${issueId}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.access;
  cache.delete(key);

  const access = await fetchAccess(userId, issueId);
  if (access !== "linear_error") {
    cache.set(key, { access, expiresAt: Date.now() + CACHE_MS });
  }
  return access;
}

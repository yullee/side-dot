export type IssueStatus =
  "backlog" | "unstarted" | "started" | "completed" | "canceled" | "triage";

export interface Issue {
  id: string; // Linear's uuid; for stored references
  identifier: string; // e.g. "ESS-123"; for display
  title: string;
  status: IssueStatus;
  url: string;
}

export type IssueLoadState = "loading" | "ok" | "not_found" | "error";
export type IssueEntry =
  | ({ loadState: "ok"; stateColor: string } & Omit<Issue, "id">)
  | { loadState: Exclude<IssueLoadState, "ok"> };

export type DriftKind =
  "spec_changed" | "issue_changed" | "both_changed" | "text_deleted";
export type DriftEntry = {
  kind: DriftKind;
  at: string;
};

export type TextChange = { baseline: string; current: string };
export type IssueAccess = "ok" | "no_access" | "linear_error";

// Response of GET /documents/:docId/issues/:issueId/diff
export type DriftDiff = {
  kind: DriftKind;
  // The client computes the current spec text from its own document
  spec?: { baseline: string };
  issue?: { title?: TextChange; description?: TextChange };
  issueUnavailable?: Exclude<IssueAccess, "ok">;
  issueUpdatedAt?: string;
};

export type DriftSide = "spec" | "issue";

export type ReviewRequest = DriftEntry &
  ({ side: "spec" } | { side: "issue"; issueUpdatedAt: string });

export type PresenceUser = {
  id: string; // Linear user id
  name: string;
  avatarUrl: string | null;
};

export type PresenceState = {
  user: PresenceUser;
  section: string | null;
  cursor?: { anchor: unknown; head: unknown } | null;
};

export const FRAGMENT_NAME = "prosemirror";
export const TITLE_NODE = "title";
export const ISSUE_LINK_MARK = "issueLink";
export const ISSUES_MAP_NAME = "issues";
export const DRIFTS_MAP_NAME = "drifts";

// Ignores whitespace-only edits
export function normalizeText(value: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

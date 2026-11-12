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

export const FRAGMENT_NAME = "prosemirror";
export const TITLE_NODE = "title";
export const ISSUE_LINK_MARK = "issueLink";
export const ISSUES_MAP_NAME = "issues";
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IssueStatus = "not_started" | "in_progress" | "done" | "canceled";

export interface Issue {
  id: string; // Linear's uuid; for stored references
  identifier: string; // e.g. "ESS-123"; for display
  title: string;
  status: IssueStatus;
}

export const FRAGMENT_NAME = "prosemirror";
export const TITLE_NODE = "title";
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

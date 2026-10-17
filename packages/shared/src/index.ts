export type IssueStatus = "not_started" | "in_progress" | "done" | "canceled";

export interface Issue {
  id: string;
  title: string;
  status: IssueStatus;
}

import type { StatusDotVariant } from "@essenti/ui";
import type { IssueStatus } from "@side-dot/shared";

export const STATUS_ORDER: IssueStatus[] = [
  "started",
  "unstarted",
  "backlog",
  "triage",
  "completed",
  "canceled",
];

const VARIANTS: Record<IssueStatus, StatusDotVariant> = {
  completed: "success",
  started: "warning",
  unstarted: "neutral",
  backlog: "neutral",
  triage: "neutral",
  canceled: "neutral",
};
const OPEN_STATUSES = new Set<IssueStatus>(["unstarted", "backlog", "triage"]);

export function statusDotProps(status: IssueStatus, color: string) {
  return {
    variant: VARIANTS[status],
    outline: OPEN_STATUSES.has(status),
    color,
  };
}

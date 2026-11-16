import { StatusDot, type StatusDotVariant } from "@essenti/ui";
import type { IssueEntry, IssueStatus } from "@side-dot/shared";

import styles from "./SyncedIssueIndicator.module.css";

type Props = {
  ids: string[];
  entries: Record<string, IssueEntry>;
};

type Dot = { status: IssueStatus; color: string };

const STATUS_ORDER: IssueStatus[] = [
  "completed",
  "started",
  "unstarted",
  "backlog",
  "triage",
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

function toDots(ids: string[], entries: Record<string, IssueEntry>): Dot[] {
  const dots = new Map<string, Dot>();
  for (const id of ids) {
    const entry: IssueEntry | undefined = entries[id];
    if (entry?.loadState !== "ok") continue;
    const dot = { status: entry.status, color: entry.stateColor };
    dots.set(`${dot.status}:${dot.color}`, dot);
  }
  return [...dots.values()].sort(
    // most advanced status first
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
}

export default function SyncedIssueIndicator({ ids, entries }: Props) {
  const dots = toDots(ids, entries);
  return (
    <div className={styles.root}>
      <span className={styles.dots}>
        {dots.map((dot) => (
          <StatusDot
            key={`${dot.status}:${dot.color}`}
            className={styles.dot}
            variant={VARIANTS[dot.status]}
            outline={OPEN_STATUSES.has(dot.status)}
            color={dot.color}
          />
        ))}
      </span>
      {ids.length} {ids.length === 1 ? "issue" : "issues"}
    </div>
  );
}

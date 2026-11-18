import type { ComponentProps } from "react";

import { StatusDot } from "@essenti/ui";
import type { IssueEntry, IssueStatus } from "@side-dot/shared";

import { STATUS_ORDER, statusDotProps } from "./issue";
import styles from "./SyncedIssueIndicator.module.css";

type Props = Omit<ComponentProps<"div">, "children"> & {
  ids: string[];
  issues: Record<string, IssueEntry>;
};

type Dot = { status: IssueStatus; color: string };

function toDots(ids: string[], issues: Record<string, IssueEntry>): Dot[] {
  const dots = new Map<string, Dot>();
  for (const id of ids) {
    const issue: IssueEntry | undefined = issues[id];
    if (issue?.loadState !== "ok") continue;
    const dot = { status: issue.status, color: issue.stateColor };
    dots.set(`${dot.status}:${dot.color}`, dot);
  }
  return [...dots.values()].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
}

export default function SyncedIssueIndicator({
  ids,
  issues,
  className,
  ...props
}: Props) {
  const dots = toDots(ids, issues);
  return (
    <div
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      <span className={styles.dots}>
        {dots.map((dot) => (
          <StatusDot
            key={`${dot.status}:${dot.color}`}
            className={styles.dot}
            {...statusDotProps(dot.status, dot.color)}
          />
        ))}
      </span>
      {ids.length} {ids.length === 1 ? "issue" : "issues"}
    </div>
  );
}

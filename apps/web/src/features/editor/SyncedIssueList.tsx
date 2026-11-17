import { DropdownItem, StatusDot } from "@essenti/ui";
import type { IssueEntry } from "@side-dot/shared";

import { STATUS_ORDER, statusDotProps } from "./issue";
import styles from "./SyncedIssueList.module.css";

type Props = {
  ids: string[];
  entries: Record<string, IssueEntry>;
  onHoverChange?: (id: string | null) => void;
};

export default function SyncedIssueList({
  ids,
  entries,
  onHoverChange,
}: Props) {
  const issues = ids
    .flatMap((id) => {
      const entry: IssueEntry | undefined = entries[id];
      return entry?.loadState === "ok" ? [{ id, ...entry }] : [];
    })
    .sort(
      (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    );

  return issues.map((issue) => (
    <DropdownItem
      key={issue.id}
      onPointerEnter={() => onHoverChange?.(issue.id)}
      onPointerLeave={() => onHoverChange?.(null)}
    >
      <StatusDot
        size="sm"
        {...statusDotProps(issue.status, issue.stateColor)}
      />
      <span className={styles.title}>{issue.title}</span>
      <span className={styles.identifier}>{issue.identifier}</span>
    </DropdownItem>
  ));
}

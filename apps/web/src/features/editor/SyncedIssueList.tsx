import { DropdownItem, StatusDot } from "@essenti/ui";
import type { IssueEntry } from "@side-dot/shared";

import { STATUS_ORDER, statusDotProps } from "./issue";
import styles from "./SyncedIssueList.module.css";

type Props = {
  ids: string[];
  issues: Record<string, IssueEntry>;
  onHoverChange?: (id: string | null) => void;
};

export default function SyncedIssueList({ ids, issues, onHoverChange }: Props) {
  const loaded = ids
    .flatMap((id) => {
      const issue: IssueEntry | undefined = issues[id];
      return issue?.loadState === "ok" ? [{ id, ...issue }] : [];
    })
    .sort(
      (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    );

  return loaded.map((issue) => (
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

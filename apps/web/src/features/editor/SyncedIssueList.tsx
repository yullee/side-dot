import { LinkBreakIcon } from "@phosphor-icons/react";

import { DropdownItem, IconButton, StatusDot } from "@essenti/ui";
import type { IssueEntry } from "@side-dot/shared";

import { STATUS_ORDER, statusDotProps } from "./issue";
import styles from "./SyncedIssueList.module.css";

type Props = {
  ids: string[];
  issues: Record<string, IssueEntry>;
  onHoverChange?: (id: string | null) => void;
  onUnlink: (id: string) => void;
};

export default function SyncedIssueList({
  ids,
  issues,
  onHoverChange,
  onUnlink,
}: Props) {
  const loaded = ids
    .flatMap((id) => {
      const issue: IssueEntry | undefined = issues[id];
      return issue?.loadState === "ok" ? [{ id, ...issue }] : [];
    })
    .sort(
      (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    );

  return loaded.map((issue) => (
    <div
      key={issue.id}
      className={styles.row}
      onPointerEnter={() => onHoverChange?.(issue.id)}
      onPointerLeave={() => onHoverChange?.(null)}
    >
      <DropdownItem className={styles.item}>
        <StatusDot
          size="sm"
          {...statusDotProps(issue.status, issue.stateColor)}
        />
        <span className={styles.title}>{issue.title}</span>
        <span className={styles.identifier}>{issue.identifier}</span>
      </DropdownItem>
      <IconButton size="sm" title="Unlink" onClick={() => onUnlink(issue.id)}>
        <LinkBreakIcon size={16} weight="light" />
      </IconButton>
    </div>
  ));
}

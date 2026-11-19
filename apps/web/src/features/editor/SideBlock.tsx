import { useState, type ComponentProps } from "react";
import type * as Y from "yjs";

import { Dropdown } from "@essenti/ui";
import type {
  DriftDiff,
  DriftEntry,
  DriftKind,
  IssueEntry,
} from "@side-dot/shared";

import DriftCard from "./DriftCard";
import DriftChanges from "./DriftChanges";
import styles from "./SideBlock.module.css";
import SyncedIssueIndicator from "./SyncedIssueIndicator";
import SyncedIssueList from "./SyncedIssueList";

type DriftItem = {
  id: string;
  drift: DriftEntry;
  issue: Extract<IssueEntry, { loadState: "ok" }> | null;
};

const KIND_ORDER: readonly DriftKind[] = [
  "text_deleted",
  "both_changed",
  "spec_changed",
  "issue_changed",
];

const KIND_LABELS: Record<DriftKind, string> = {
  text_deleted: "Linked text deleted",
  both_changed: "Spec and issue changed",
  spec_changed: "Spec changed",
  issue_changed: "Issue changed in Linear",
};

// Issue that failed to load still shows its card
function findDriftItems(
  ids: string[],
  issues: Record<string, IssueEntry>,
  drifts: Record<string, DriftEntry>,
): DriftItem[] {
  return ids
    .flatMap((id): DriftItem[] => {
      const drift = drifts[id];
      const issue: IssueEntry | undefined = issues[id];
      if (!drift || !issue) return [];
      if (issue.loadState === "ok") return [{ id, drift, issue }];
      if (issue.loadState === "error") return [{ id, drift, issue: null }];
      return [];
    })
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.drift.kind) - KIND_ORDER.indexOf(b.drift.kind) ||
        a.drift.at.localeCompare(b.drift.at),
    );
}

type Props = Omit<ComponentProps<"div">, "children"> & {
  ids: string[];
  issues: Record<string, IssueEntry>;
  drifts: Record<string, DriftEntry>;
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  onIssueHover: (id: string | null) => void;
  onIssueUnlink: (id: string) => void;
};

export default function SideBlock({
  ids,
  issues,
  drifts,
  fragment,
  loadDiff,
  onIssueHover,
  onIssueUnlink,
  className,
  ...props
}: Props) {
  const [page, setPage] = useState(1);
  const items = findDriftItems(ids, issues, drifts);
  const current = items[Math.min(page, items.length) - 1];

  return (
    <div
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      {current && (
        <DriftCard
          className={styles.driftCard}
          issue={current.issue}
          page={page}
          count={items.length}
          onPageChange={setPage}
        >
          {fragment && (
            <DriftChanges
              key={`${current.id}:${current.drift.kind}:${current.drift.at}`}
              issueId={current.id}
              fragment={fragment}
              load={() => loadDiff(current.id)}
              fallback={KIND_LABELS[current.drift.kind]}
            />
          )}
        </DriftCard>
      )}
      <Dropdown
        openOn="hover"
        trigger={<SyncedIssueIndicator ids={ids} issues={issues} />}
        onToggle={(event) => {
          if (event.newState === "closed") onIssueHover(null);
        }}
      >
        <SyncedIssueList
          ids={ids}
          issues={issues}
          onHoverChange={onIssueHover}
          onUnlink={onIssueUnlink}
        />
      </Dropdown>
    </div>
  );
}

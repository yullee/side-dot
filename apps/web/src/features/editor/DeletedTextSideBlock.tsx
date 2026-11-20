import type * as Y from "yjs";

import type { DriftDiff, DriftEntry, IssueEntry } from "@side-dot/shared";

import styles from "./DeletedTextSideBlock.module.css";
import DriftCards, { type ActionOutcome } from "./DriftCards";
import { findDriftItems } from "./driftItems";

type Props = {
  linkedIds: string[];
  issues: Record<string, IssueEntry>;
  drifts: Record<string, DriftEntry>;
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  comment: (issueId: string, seen: DriftEntry) => Promise<ActionOutcome>;
  onUnlink: (issueId: string) => void;
};

export default function DeletedTextSideBlock({
  linkedIds,
  issues,
  drifts,
  fragment,
  loadDiff,
  comment,
  onUnlink,
}: Props) {
  const ids = Object.keys(drifts).filter(
    (id) => drifts[id].kind === "text_deleted" && !linkedIds.includes(id),
  );
  const items = findDriftItems(ids, issues, drifts);
  if (items.length === 0) return null;

  return (
    <section className={styles.root}>
      <h2 className={styles.heading}>Removed from spec</h2>
      <DriftCards
        items={items}
        fragment={fragment}
        loadDiff={loadDiff}
        comment={comment}
        onUnlink={onUnlink}
      />
    </section>
  );
}

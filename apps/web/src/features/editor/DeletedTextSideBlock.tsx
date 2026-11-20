import type * as Y from "yjs";

import { Button } from "@essenti/ui";
import type { DriftDiff, DriftEntry, IssueEntry } from "@side-dot/shared";

import styles from "./DeletedTextSideBlock.module.css";
import DriftCards from "./DriftCards";
import { findDriftItems } from "./driftItems";

type Props = {
  linkedIds: string[];
  issues: Record<string, IssueEntry>;
  drifts: Record<string, DriftEntry>;
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  onUnlink: (issueId: string) => void;
};

export default function DeletedTextSideBlock({
  linkedIds,
  issues,
  drifts,
  fragment,
  loadDiff,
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
        action={(issueId) => (
          <Button size="sm" onClick={() => onUnlink(issueId)}>
            Unlink
          </Button>
        )}
      />
    </section>
  );
}

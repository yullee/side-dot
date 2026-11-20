import type { ComponentProps } from "react";
import type * as Y from "yjs";

import { Dropdown } from "@essenti/ui";
import type {
  DriftDiff,
  DriftEntry,
  IssueEntry,
  ReviewRequest,
} from "@side-dot/shared";

import DriftCards, { type ActionOutcome } from "./DriftCards";
import { findDriftItems } from "./driftItems";
import styles from "./SideBlock.module.css";
import SyncedIssueIndicator from "./SyncedIssueIndicator";
import SyncedIssueList from "./SyncedIssueList";

type Props = Omit<ComponentProps<"div">, "children"> & {
  ids: string[];
  issues: Record<string, IssueEntry>;
  drifts: Record<string, DriftEntry>;
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  review: (issueId: string, request: ReviewRequest) => Promise<ActionOutcome>;
  comment: (issueId: string, seen: DriftEntry) => Promise<ActionOutcome>;
  onIssueHover: (id: string | null) => void;
  onIssueUnlink: (id: string) => void;
};

export default function SideBlock({
  ids,
  issues,
  drifts,
  fragment,
  loadDiff,
  review,
  comment,
  onIssueHover,
  onIssueUnlink,
  className,
  ...props
}: Props) {
  const items = findDriftItems(ids, issues, drifts).filter(
    ({ drift }) => drift.kind !== "text_deleted",
  );

  return (
    <div
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      <DriftCards
        className={styles.driftCard}
        items={items}
        fragment={fragment}
        loadDiff={loadDiff}
        review={review}
        comment={comment}
      />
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

import type { ComponentProps } from "react";

import { Button, Dropdown } from "@essenti/ui";
import type { IssueEntry } from "@side-dot/shared";

import DriftCard from "./DriftCard";
import styles from "./SideBlock.module.css";
import SyncedIssueIndicator from "./SyncedIssueIndicator";
import SyncedIssueList from "./SyncedIssueList";

type Props = Omit<ComponentProps<"div">, "children"> & {
  ids: string[];
  issues: Record<string, IssueEntry>;
  onIssueHover: (id: string | null) => void;
};

export default function SideBlock({
  ids,
  issues,
  onIssueHover,
  className,
  ...props
}: Props) {
  return (
    <div
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      {/* TEMP: drift card preview with mock content */}
      {ids.slice(0, 1).flatMap((id) => {
        const issue = issues[id];
        if (issue?.loadState !== "ok") return [];
        return (
          <DriftCard
            key={id}
            className={styles.driftCard}
            issue={issue}
            page={1}
            count={2}
            action={<Button>Update issue</Button>}
          >
            <p style={{ margin: 0 }}>
              Description: <s>five</s> → ten
            </p>
          </DriftCard>
        );
      })}
      <Dropdown
        openOn="hover"
        trigger={<SyncedIssueIndicator ids={ids} entries={issues} />}
        onToggle={(event) => {
          if (event.newState === "closed") onIssueHover(null);
        }}
      >
        <SyncedIssueList
          ids={ids}
          entries={issues}
          onHoverChange={onIssueHover}
        />
      </Dropdown>
    </div>
  );
}

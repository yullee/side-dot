import { ArrowUpRightIcon, DotsThreeIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";

import { Card, Dropdown, IconButton, Pager, StatusDot } from "@essenti/ui";
import type { IssueEntry } from "@side-dot/shared";

import styles from "./DriftCard.module.css";
import { statusDotProps } from "./issue";

type Props = ComponentProps<typeof Card> & {
  issue: Extract<IssueEntry, { loadState: "ok" }> | null; // null when the issue couldn't be loaded
  page: number;
  count: number;
  onPageChange?: (page: number) => void;
  menu?: ReactNode;
  action?: ReactNode;
};

export default function DriftCard({
  issue,
  page,
  count,
  onPageChange,
  menu,
  action,
  className,
  children,
  ...props
}: Props) {
  return (
    <Card
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      {issue ? (
        <div className={styles.header}>
          <span className={styles.dot}>
            <StatusDot
              size="sm"
              {...statusDotProps(issue.status, issue.stateColor)}
            />
          </span>
          <p className={styles.heading}>
            <span className={styles.identifier}>{issue.identifier}</span>{" "}
            {issue.title}
          </p>
          <IconButton
            size="sm"
            title="Open in Linear"
            onClick={() => window.open(issue.url, "_blank", "noopener")}
          >
            <ArrowUpRightIcon size={16} weight="light" />
          </IconButton>
        </div>
      ) : (
        <div className={styles.header}>
          <p className={styles.heading}>Issue unavailable</p>
        </div>
      )}
      {children}
      <div className={styles.footer}>
        {count > 1 && (
          <Pager page={page} count={count} onPageChange={onPageChange} />
        )}
        <div className={styles.actions}>
          {menu && (
            <Dropdown
              trigger={
                <IconButton size="sm">
                  <DotsThreeIcon size={16} weight="bold" />
                </IconButton>
              }
            >
              {menu}
            </Dropdown>
          )}
          {action}
        </div>
      </div>
    </Card>
  );
}

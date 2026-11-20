import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import type * as Y from "yjs";

import { Button } from "@essenti/ui";
import type { DriftDiff, DriftSide, ReviewRequest } from "@side-dot/shared";

import DriftCard from "./DriftCard";
import styles from "./DriftCards.module.css";
import DriftChanges from "./DriftChanges";
import { KIND_LABELS, type DriftItem } from "./driftItems";

export type ReviewOutcome =
  "ok" | "drift_changed" | "no_access" | "linear_error" | "error";

type Props = {
  items: DriftItem[];
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  review?: (issueId: string, request: ReviewRequest) => Promise<ReviewOutcome>;
  action?: (issueId: string) => ReactNode;
  className?: string;
};

type CardProps = Omit<Props, "items"> & {
  item: DriftItem;
  page: number;
  count: number;
  onPageChange: (page: number) => void;
};

const LOCK_MS = 5_000; // 5 seconds

const OUTCOME_NOTES: Record<Exclude<ReviewOutcome, "ok">, string> = {
  drift_changed: "This changed since you opened it. Check the latest changes.",
  no_access: "You have no access to this issue in Linear.",
  linear_error: "Couldn't reach Linear. Try again.",
  error: "Couldn't save. Try again.",
};

function DriftItemCard({
  item,
  page,
  count,
  onPageChange,
  fragment,
  loadDiff,
  review,
  action,
  className,
}: CardProps) {
  const { id, drift } = item;
  const [diff, setDiff] = useState<DriftDiff | null>(null);
  const [loads, setLoads] = useState(0);
  const [sending, setSending] = useState(false);
  const [locked, setLocked] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const load = useEffectEvent(() => loadDiff(id));

  useEffect(() => {
    let current = true;
    load()
      .then((next) => current && setDiff(next))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [loads]);

  //TODO: add a loading state
  useEffect(() => {
    if (!locked) return;
    const timer = setTimeout(() => setLocked(false), LOCK_MS);
    return () => clearTimeout(timer);
  }, [locked]);

  const handleReview = async (side: DriftSide) => {
    if (!review) return;
    const { kind, at } = drift;
    const issueUpdatedAt = diff?.issueUpdatedAt;
    if (side === "issue" && !issueUpdatedAt) return;
    const request: ReviewRequest =
      side === "issue"
        ? { side, kind, at, issueUpdatedAt: issueUpdatedAt! }
        : { side, kind, at };

    setSending(true);
    setNote(null);
    const outcome = await review(id, request);
    setSending(false);
    if (outcome === "ok") {
      setLocked(true);
      return;
    }
    setNote(OUTCOME_NOTES[outcome]);
    if (outcome === "drift_changed") setLoads((n) => n + 1);
  };

  const disabled = sending || locked;
  const canReviewIssue =
    (drift.kind === "issue_changed" || drift.kind === "both_changed") &&
    diff?.issueUpdatedAt !== undefined &&
    !diff.issueUnavailable;
  const canDismiss =
    drift.kind === "spec_changed" || drift.kind === "both_changed";

  return (
    <DriftCard
      className={className}
      issue={item.issue}
      page={page}
      count={count}
      onPageChange={onPageChange}
      action={
        <>
          {review && canDismiss && (
            <Button
              size="sm"
              disabled={disabled}
              onClick={() => handleReview("spec")}
            >
              Dismiss
            </Button>
          )}
          {review && canReviewIssue && (
            <Button
              size="sm"
              disabled={disabled}
              onClick={() => handleReview("issue")}
            >
              Mark as reviewed
            </Button>
          )}
          {action?.(id)}
        </>
      }
    >
      {fragment && (
        <DriftChanges
          issueId={id}
          fragment={fragment}
          diff={diff}
          fallback={KIND_LABELS[drift.kind]}
        />
      )}
      {note && <p className={styles.note}>{note}</p>}
    </DriftCard>
  );
}

export default function DriftCards({ items, ...props }: Props) {
  const [page, setPage] = useState(1);
  const current = items[Math.min(page, items.length) - 1];
  if (!current) return null;

  return (
    <DriftItemCard
      key={`${current.id}:${current.drift.kind}:${current.drift.at}`}
      {...props}
      item={current}
      page={page}
      count={items.length}
      onPageChange={setPage}
    />
  );
}

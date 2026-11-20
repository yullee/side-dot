import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type * as Y from "yjs";

import { Button, DropdownItem } from "@essenti/ui";
import type {
  DriftDiff,
  DriftEntry,
  DriftSide,
  ReviewRequest,
} from "@side-dot/shared";

import DriftCard from "./DriftCard";
import styles from "./DriftCards.module.css";
import DriftChanges from "./DriftChanges";
import { KIND_LABELS, type DriftItem } from "./driftItems";

export type ActionOutcome =
  | "ok"
  | "drift_changed"
  | "no_access"
  | "reauth_required"
  | "linear_error"
  | "error";

type Props = {
  items: DriftItem[];
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  review?: (issueId: string, request: ReviewRequest) => Promise<ActionOutcome>;
  comment?: (issueId: string, seen: DriftEntry) => Promise<ActionOutcome>;
  onUnlink?: (issueId: string) => void;
  className?: string;
};

type CardProps = Omit<Props, "items"> & {
  item: DriftItem;
  page: number;
  count: number;
  onPageChange: (page: number) => void;
};

type Note = { text: string; link?: { label: string; href: string } };

const LOCK_MS = 5_000; // 5 seconds

const NOTES: Record<Exclude<ActionOutcome, "ok">, string> = {
  drift_changed: "This changed since you opened it. Check the latest changes.",
  no_access: "You have no access to this issue in Linear.",
  reauth_required: "Reconnect Linear to comment.",
  linear_error: "Couldn't reach Linear. Try again.",
  error: "Couldn't save. Try again.",
};

function toNote(outcome: Exclude<ActionOutcome, "ok">): Note {
  if (outcome !== "reauth_required") return { text: NOTES[outcome] };
  const returnTo = `${location.pathname}${location.search}`;
  return {
    text: NOTES[outcome],
    link: {
      label: "Reconnect",
      href: `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
    },
  };
}

function DriftItemCard({
  item,
  page,
  count,
  onPageChange,
  fragment,
  loadDiff,
  review,
  comment,
  onUnlink,
  className,
}: CardProps) {
  const { id, drift } = item;
  const rootRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [diff, setDiff] = useState<DriftDiff | null>(null);
  const [loads, setLoads] = useState(0);
  const requested = useRef(-1);
  const [sending, setSending] = useState(false);
  const [locked, setLocked] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const load = useEffectEvent(() => loadDiff(id));

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Loads once per reload
  useEffect(() => {
    if (!visible || requested.current === loads) return;
    requested.current = loads;
    load()
      .then((next) => {
        if (requested.current === loads) setDiff(next);
      })
      .catch(() => {});
  }, [visible, loads]);

  useEffect(() => {
    if (!locked) return;
    const timer = setTimeout(() => setLocked(false), LOCK_MS);
    return () => clearTimeout(timer);
  }, [locked]);

  const run = async (send: () => Promise<ActionOutcome>) => {
    setSending(true);
    setNote(null);
    const outcome = await send();
    setSending(false);
    if (outcome === "ok") {
      setLocked(true);
      return;
    }
    setNote(toNote(outcome));
    if (outcome === "drift_changed") setLoads((n) => n + 1);
  };

  const handleReview = (side: DriftSide) => {
    if (!review) return;
    const { kind, at } = drift;
    if (side === "spec") {
      void run(() => review(id, { side, kind, at }));
      return;
    }
    const issueUpdatedAt = diff?.issueUpdatedAt;
    if (!issueUpdatedAt) return;
    void run(() => review(id, { side, kind, at, issueUpdatedAt }));
  };

  const handleComment = () => {
    if (!comment) return;
    const { kind, at } = drift;
    void run(() => comment(id, { kind, at }));
  };

  const { kind } = drift;
  const specKind = kind === "spec_changed" || kind === "both_changed";
  const issueKind = kind === "issue_changed" || kind === "both_changed";
  const busy = sending || locked;
  // Buttons that act on what changed wait until the diff is shown
  const loaded = diff !== null;

  const menu: ReactNode[] = [];
  if (review && specKind) {
    menu.push(
      <DropdownItem key="dismiss" onClick={() => handleReview("spec")}>
        No update needed
      </DropdownItem>,
    );
  }
  if (onUnlink && kind === "text_deleted") {
    menu.push(
      <DropdownItem key="unlink" onClick={() => onUnlink(id)}>
        Unlink
      </DropdownItem>,
    );
  }

  return (
    <DriftCard
      ref={rootRef}
      className={className}
      issue={item.issue}
      page={page}
      count={count}
      onPageChange={onPageChange}
      menu={menu.length > 0 ? menu : undefined}
      action={
        <>
          {review && issueKind && !diff?.issueUnavailable && (
            <Button
              size="sm"
              disabled={busy || !diff?.issueUpdatedAt}
              onClick={() => handleReview("issue")}
            >
              Mark as reviewed
            </Button>
          )}
          {comment && (specKind || kind === "text_deleted") && (
            <Button
              size="sm"
              disabled={busy || !loaded}
              onClick={handleComment}
            >
              {kind === "text_deleted"
                ? "Comment & unlink"
                : "Comment on issue"}
            </Button>
          )}
        </>
      }
    >
      {fragment && (
        <DriftChanges
          issueId={id}
          fragment={fragment}
          diff={diff}
          active={visible}
          fallback={KIND_LABELS[kind]}
        />
      )}
      {note && (
        <p className={styles.note}>
          {note.text}{" "}
          {note.link && <a href={note.link.href}>{note.link.label}</a>}
        </p>
      )}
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

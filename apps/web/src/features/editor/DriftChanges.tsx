import { ArrowRightIcon } from "@phosphor-icons/react";
import { diffWordsWithSpace, type ChangeObject } from "diff";
import { useEffect, useEffectEvent, useState } from "react";
import type * as Y from "yjs";

import {
  normalizeText,
  type DriftDiff,
  type IssueAccess,
} from "@side-dot/shared";
import { extractLinkedText } from "@side-dot/shared/linked-text";

import styles from "./DriftChanges.module.css";

type Props = {
  issueId: string;
  fragment: Y.XmlFragment;
  load: () => Promise<DriftDiff | null>;
  fallback: string;
};

type Edit = { removed: string; added: string };

type Row = { label: string; edits: Edit[] };

const MAX_EDIT_TOKENS = 200;

const UNAVAILABLE_NOTES: Record<Exclude<IssueAccess, "ok">, string> = {
  no_access: "You have no access to this issue in Linear.",
  linear_error: "Couldn't load issue changes from Linear.",
};

function groupEdits(parts: ChangeObject<string>[]): Edit[] {
  const edits: Edit[] = [];
  let open: Edit | null = null;
  parts.forEach((part, index) => {
    if (part.removed || part.added) {
      if (!open) edits.push((open = { removed: "", added: "" }));
      open[part.removed ? "removed" : "added"] += part.value;
      return;
    }

    const between = open && !part.value.trim() && index < parts.length - 1;
    if (between && open) {
      open.removed += part.value;
      open.added += part.value;
    } else {
      open = null;
    }
  });
  return edits.map(({ removed, added }) => ({
    removed: removed.trim(),
    added: added.trim(),
  }));
}

// One edit for the words between the common start and end
function toSingleEdit(before: string, after: string): Edit {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return {
    removed: a.slice(start, endA).join("").trim(),
    added: b.slice(start, endB).join("").trim(),
  };
}

function toRow(label: string, baseline: string, current: string): Row {
  const before = normalizeText(baseline);
  const after = normalizeText(current);
  const parts = diffWordsWithSpace(before, after, {
    maxEditLength: MAX_EDIT_TOKENS,
  });
  const edits = parts ? groupEdits(parts) : [toSingleEdit(before, after)];
  return { label, edits };
}

function Change({ label, edits }: Row) {
  return (
    <>
      <span className={styles.label}>{label}</span>
      <div className={styles.edits}>
        {edits.map(({ removed, added }, index) => (
          <div key={index} className={styles.edit}>
            {removed && <del className={styles.removed}>{removed}</del>}
            {removed && added && (
              <ArrowRightIcon
                className={styles.arrow}
                size={14}
                weight="light"
              />
            )}
            {added && <ins className={styles.added}>{added}</ins>}
          </div>
        ))}
      </div>
    </>
  );
}

export default function DriftChanges({
  issueId,
  fragment,
  load,
  fallback,
}: Props) {
  const [diff, setDiff] = useState<DriftDiff | null>(null);
  const [specText, setSpecText] = useState<string | null>(null);
  const loadDiff = useEffectEvent(load);
  const hasSpec = diff?.spec !== undefined;

  // The parent remounts this with a new key when the drift changes
  useEffect(() => {
    let current = true;
    loadDiff()
      .then((next) => current && setDiff(next))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  // Recomputes the current spec text at most once per frame while typing
  useEffect(() => {
    if (!hasSpec) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const text = extractLinkedText(fragment, issueId).get(issueId);
        setSpecText(text ?? "");
      });
    };
    update();
    fragment.observeDeep(update);
    return () => {
      cancelAnimationFrame(frame);
      fragment.unobserveDeep(update);
    };
  }, [fragment, issueId, hasSpec]);

  const rows: Row[] = [];
  if (diff?.spec && specText !== null) {
    rows.push(toRow("Spec", diff.spec.baseline, specText));
  }
  if (diff?.issue?.title) {
    const { baseline, current } = diff.issue.title;
    rows.push(toRow("Title", baseline, current));
  }
  if (diff?.issue?.description) {
    const { baseline, current } = diff.issue.description;
    rows.push(toRow("Description", baseline, current));
  }
  const changed = rows.filter(({ edits }) => edits.length > 0);

  return (
    <div className={styles.root}>
      {changed.length > 0 ? (
        <div className={styles.changes}>
          {changed.map((row) => (
            <Change key={row.label} {...row} />
          ))}
        </div>
      ) : (
        <p className={styles.note}>{fallback}</p>
      )}
      {diff?.issueUnavailable && (
        <p className={styles.note}>
          {UNAVAILABLE_NOTES[diff.issueUnavailable]}
        </p>
      )}
    </div>
  );
}

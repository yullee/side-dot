import { useState, type ReactNode } from "react";
import type * as Y from "yjs";

import type { DriftDiff } from "@side-dot/shared";

import DriftCard from "./DriftCard";
import DriftChanges from "./DriftChanges";
import { KIND_LABELS, type DriftItem } from "./driftItems";

type Props = {
  items: DriftItem[];
  fragment: Y.XmlFragment | null;
  loadDiff: (issueId: string) => Promise<DriftDiff | null>;
  action?: (issueId: string) => ReactNode;
  className?: string;
};

export default function DriftCards({
  items,
  fragment,
  loadDiff,
  action,
  className,
}: Props) {
  const [page, setPage] = useState(1);
  const current = items[Math.min(page, items.length) - 1];
  if (!current) return null;

  return (
    <DriftCard
      className={className}
      issue={current.issue}
      page={page}
      count={items.length}
      onPageChange={setPage}
      action={action?.(current.id)}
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
  );
}

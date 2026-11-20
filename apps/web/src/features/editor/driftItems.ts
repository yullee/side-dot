import type { DriftEntry, DriftKind, IssueEntry } from "@side-dot/shared";

export type DriftItem = {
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

export const KIND_LABELS: Record<DriftKind, string> = {
  text_deleted: "Linked text deleted",
  both_changed: "Spec and issue changed",
  spec_changed: "Spec changed",
  issue_changed: "Issue changed in Linear",
};

export function findDriftItems(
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

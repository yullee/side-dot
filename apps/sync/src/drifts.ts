import * as Y from "yjs";

import {
  getDocumentIssues,
  updateDivergence,
  upsertIssueBaseline,
  upsertSpecBaseline,
  type DocumentIssue,
} from "@side-dot/db";
import {
  DRIFTS_MAP_NAME,
  type DriftEntry,
  type DriftKind,
  type IssueStatus,
} from "@side-dot/shared";

// Never written to a shared map: users may not have access to the issue
export type IssueContent = { title: string; description: string | null };

export type FetchedIssue = IssueContent & {
  id: string;
  status: IssueStatus;
  updatedAt: Date;
};

const ORIGIN = Symbol("drifts");
const SPEC_KINDS: readonly DriftKind[] = ["spec_changed", "both_changed"];

function getOrCreate(
  baselines: Map<string, DocumentIssue>,
  issueId: string,
): DocumentIssue {
  let baseline = baselines.get(issueId);
  if (!baseline) {
    baseline = {
      issueId,
      specText: null,
      specBaselinedAt: null,
      issueTitle: null,
      issueDescription: null,
      issueBaselinedAt: null,
      specDivergedAt: null,
      statusAtDivergence: null,
    };
    baselines.set(issueId, baseline);
  }
  return baseline;
}

// Ignores whitespace-only edits
function normalize(value: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function findKind(
  baseline: DocumentIssue,
  text: string,
  issue: FetchedIssue | undefined,
): DriftKind | null {
  const specChanged =
    baseline.specBaselinedAt !== null &&
    normalize(text) !== normalize(baseline.specText);
  const issueChanged =
    baseline.issueBaselinedAt !== null &&
    issue !== undefined &&
    (normalize(issue.title) !== normalize(baseline.issueTitle) ||
      normalize(issue.description) !== normalize(baseline.issueDescription));
  if (specChanged && issueChanged) return "both_changed";
  if (specChanged) return "spec_changed";
  if (issueChanged) return "issue_changed";
  return null;
}

type TextChange = { baseline: string; current: string };

export type DriftDiff = {
  kind: DriftKind;
  spec?: TextChange;
  issue?: { title?: TextChange; description?: TextChange };
};

// Includes only the spec and issue fields that changed
export function toDiff(
  kind: DriftKind,
  baseline: DocumentIssue,
  text: string | undefined,
  issue: FetchedIssue | undefined,
): DriftDiff {
  const diff: DriftDiff = { kind };
  if (kind !== "issue_changed") {
    diff.spec = {
      baseline: baseline.specText ?? "",
      current: kind === "text_deleted" ? "" : (text ?? ""),
    };
  }
  if ((kind === "issue_changed" || kind === "both_changed") && issue) {
    const changes: NonNullable<DriftDiff["issue"]> = {};
    if (normalize(issue.title) !== normalize(baseline.issueTitle)) {
      changes.title = {
        baseline: baseline.issueTitle ?? "",
        current: issue.title,
      };
    }
    if (normalize(issue.description) !== normalize(baseline.issueDescription)) {
      changes.description = {
        baseline: baseline.issueDescription ?? "",
        current: issue.description ?? "",
      };
    }
    if (changes.title || changes.description) diff.issue = changes;
  }
  return diff;
}

export class RoomDrifts {
  private readonly map: Y.Map<DriftEntry>;
  private baselines?: Promise<Map<string, DocumentIssue>>;
  private linkedText = new Map<string, string>();
  private readonly issues = new Map<string, FetchedIssue>();
  private readonly writes = new Map<string, Promise<void>>();
  private destroyed = false;

  constructor(
    private readonly name: string,
    private readonly doc: Y.Doc,
    private readonly fetchStatus: (
      issueId: string,
    ) => Promise<IssueStatus | null>,
  ) {
    this.map = doc.getMap(DRIFTS_MAP_NAME);
    this.map.observe(this.onMapChange);
  }

  destroy() {
    this.destroyed = true;
    this.map.unobserve(this.onMapChange);
  }

  async updateSpec(linkedText: Map<string, string>) {
    this.linkedText = linkedText;
    const baselines = await this.loadBaselines();
    if (!baselines) return;

    for (const [issueId, text] of linkedText) {
      const baseline = getOrCreate(baselines, issueId);
      if (baseline.specBaselinedAt !== null) continue;
      baseline.specText = text;
      baseline.specBaselinedAt = new Date();
      this.enqueue(issueId, () =>
        upsertSpecBaseline(this.name, issueId, text).catch((err) => {
          baseline.specText = null;
          baseline.specBaselinedAt = null;
          throw err;
        }),
      );
    }
    this.compute(baselines);
    await this.settle();
  }

  async updateIssues(issues: FetchedIssue[]) {
    for (const { id, title, description, status, updatedAt } of issues) {
      this.issues.set(id, { id, title, description, status, updatedAt });
    }
    const baselines = await this.loadBaselines();
    if (!baselines) return;

    for (const { id, title, description } of issues) {
      const baseline = getOrCreate(baselines, id);
      if (baseline.issueBaselinedAt !== null) continue;
      baseline.issueTitle = title;
      baseline.issueDescription = description;
      baseline.issueBaselinedAt = new Date();
      this.enqueue(id, () =>
        upsertIssueBaseline(this.name, id, { title, description }).catch(
          (err) => {
            baseline.issueTitle = null;
            baseline.issueDescription = null;
            baseline.issueBaselinedAt = null;
            throw err;
          },
        ),
      );
    }
    this.compute(baselines);
    await this.settle();
  }

  // Returns null when the issue has no drift
  async getDiff(issueId: string): Promise<DriftDiff | null> {
    const drift = this.map.get(issueId);
    const baselines = await this.loadBaselines();
    const baseline = baselines?.get(issueId);
    if (!drift || !baseline) return null;
    return toDiff(
      drift.kind,
      baseline,
      this.linkedText.get(issueId),
      this.issues.get(issueId),
    );
  }

  private compute(baselines: Map<string, DocumentIssue>) {
    const drifts = new Map<string, DriftEntry>();
    for (const [issueId, text] of this.linkedText) {
      const baseline = baselines.get(issueId);
      if (!baseline) continue;
      const issue = this.issues.get(issueId);
      const kind = findKind(baseline, text, issue);

      if (kind && SPEC_KINDS.includes(kind)) {
        const at = baseline.specDivergedAt ?? this.recordDivergence(baseline);
        drifts.set(issueId, { kind, at: at.toISOString() });
        continue;
      }
      if (baseline.specDivergedAt) this.clearDivergence(baseline);
      if (kind && issue) {
        drifts.set(issueId, { kind, at: issue.updatedAt.toISOString() });
      }
    }
    this.write(drifts);
  }

  // Sets the time before fetching the status
  private recordDivergence(baseline: DocumentIssue): Date {
    const { issueId } = baseline;
    const at = new Date();
    baseline.specDivergedAt = at;
    this.enqueue(issueId, async () => {
      if (baseline.specDivergedAt !== at) return;
      const fetched = await this.fetchStatus(issueId).catch(() => null);
      const status = fetched ?? this.issues.get(issueId)?.status ?? null;
      if (baseline.specDivergedAt === at) baseline.statusAtDivergence = status;
      await updateDivergence(this.name, issueId, { at, status });
    });
    return at;
  }

  private clearDivergence(baseline: DocumentIssue) {
    baseline.specDivergedAt = null;
    baseline.statusAtDivergence = null;
    this.enqueue(baseline.issueId, () =>
      updateDivergence(this.name, baseline.issueId, null),
    );
  }

  private enqueue(issueId: string, write: () => Promise<void>) {
    const previous = this.writes.get(issueId) ?? Promise.resolve();
    this.writes.set(
      issueId,
      previous.then(write).catch((err) => {
        console.error(`[drifts] room=${this.name} write failed`, err);
      }),
    );
  }

  private async settle() {
    await Promise.all(this.writes.values());
  }

  private write(drifts: Map<string, DriftEntry>) {
    if (this.destroyed) return;
    this.doc.transact(() => {
      for (const id of [...this.map.keys()]) {
        if (!drifts.has(id)) this.map.delete(id);
      }
      for (const [id, drift] of drifts) {
        const current = this.map.get(id);
        if (current?.kind !== drift.kind || current.at !== drift.at) {
          this.map.set(id, drift);
        }
      }
    }, ORIGIN);
  }

  private onMapChange = (event: Y.YMapEvent<DriftEntry>) => {
    if (event.transaction.origin === ORIGIN || this.destroyed) return;
    console.warn(`[drifts] room=${this.name} reverted a client change`);
    this.doc.transact(() => {
      event.changes.keys.forEach((change, id) => {
        if (change.action === "add") this.map.delete(id);
        else this.map.set(id, change.oldValue);
      });
    }, ORIGIN);
  };

  private async loadBaselines(): Promise<Map<string, DocumentIssue> | null> {
    this.baselines ??= getDocumentIssues(this.name).then(
      (rows) => new Map(rows.map((row) => [row.issueId, row])),
    );
    try {
      return await this.baselines;
    } catch (err) {
      this.baselines = undefined;
      console.error(`[drifts] room=${this.name} baselines load failed`, err);
      return null;
    }
  }
}

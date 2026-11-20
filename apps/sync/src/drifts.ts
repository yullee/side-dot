import * as Y from "yjs";

import {
  deleteDocumentIssue,
  getDocumentIssues,
  updateDivergence,
  upsertIssueBaseline,
  upsertSpecBaseline,
  type DocumentIssue,
} from "@side-dot/db";
import {
  DRIFTS_MAP_NAME,
  FRAGMENT_NAME,
  normalizeText,
  type DriftDiff,
  type DriftEntry,
  type DriftKind,
  type DriftSide,
  type IssueStatus,
  type ReviewRequest,
} from "@side-dot/shared";
import { extractLinkedText } from "@side-dot/shared/linked-text";

// Never written to a shared map: users may not have access to the issue
export type IssueContent = { title: string; description: string | null };

export type FetchedIssue = IssueContent & {
  id: string;
  status: IssueStatus;
  updatedAt: Date;
};

const ORIGIN = Symbol("drifts");
const SPEC_KINDS: readonly DriftKind[] = [
  "text_deleted",
  "spec_changed",
  "both_changed",
];
const UNLINK_WAIT_MS = 10_000; // 10 seconds
const SIDE_KINDS: Record<DriftSide, readonly DriftKind[]> = {
  spec: ["spec_changed", "both_changed", "text_deleted"],
  issue: ["issue_changed", "both_changed"],
};
const REVIEWABLE_KINDS: Record<DriftSide, readonly DriftKind[]> = {
  spec: ["spec_changed", "both_changed"],
  issue: ["issue_changed", "both_changed"],
};

export type ReviewResult = "ok" | "drift_changed" | "invalid_side";
export type DriftComparison = "none" | "same" | "changed";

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

function findKind(
  baseline: DocumentIssue,
  text: string | undefined,
  issue: FetchedIssue | undefined,
): DriftKind | null {
  if (text === undefined) {
    return baseline.specBaselinedAt !== null ? "text_deleted" : null;
  }
  const specChanged =
    baseline.specBaselinedAt !== null &&
    normalizeText(text) !== normalizeText(baseline.specText);
  const issueChanged =
    baseline.issueBaselinedAt !== null &&
    issue !== undefined &&
    (normalizeText(issue.title) !== normalizeText(baseline.issueTitle) ||
      normalizeText(issue.description) !==
        normalizeText(baseline.issueDescription));
  if (specChanged && issueChanged) return "both_changed";
  if (specChanged) return "spec_changed";
  if (issueChanged) return "issue_changed";
  return null;
}

// Includes only the spec and issue fields that changed
export function toDiff(
  kind: DriftKind,
  baseline: DocumentIssue,
  issue: FetchedIssue | undefined,
): DriftDiff {
  const diff: DriftDiff = { kind };
  if (kind !== "issue_changed") {
    diff.spec = { baseline: baseline.specText ?? "" };
  }
  if ((kind === "issue_changed" || kind === "both_changed") && issue) {
    diff.issueUpdatedAt = issue.updatedAt.toISOString();
    const changes: NonNullable<DriftDiff["issue"]> = {};
    if (normalizeText(issue.title) !== normalizeText(baseline.issueTitle)) {
      changes.title = {
        baseline: baseline.issueTitle ?? "",
        current: issue.title,
      };
    }
    if (
      normalizeText(issue.description) !==
      normalizeText(baseline.issueDescription)
    ) {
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
  private readonly writes = new Map<string, Promise<boolean>>();
  private readonly unlinkedAt = new Map<string, number>();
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
    for (const [issueId, at] of this.unlinkedAt) {
      if (!linkedText.has(issueId) || Date.now() - at > UNLINK_WAIT_MS) {
        this.unlinkedAt.delete(issueId);
      }
    }
    const baselines = await this.loadBaselines();
    if (!baselines) return;

    for (const [issueId, text] of linkedText) {
      if (this.unlinkedAt.has(issueId)) continue;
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
      if (this.unlinkedAt.has(id)) continue;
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

  isUnlinked(issueId: string): boolean {
    return this.unlinkedAt.has(issueId);
  }

  async unlink(issueId: string) {
    if (this.linkedText.has(issueId)) this.unlinkedAt.set(issueId, Date.now());
    const deleted = await this.enqueue(issueId, () =>
      deleteDocumentIssue(this.name, issueId),
    );
    if (!deleted) {
      this.unlinkedAt.delete(issueId);
      throw new Error(`Couldn't unlink issue ${issueId}`);
    }
    this.issues.delete(issueId);
    (await this.loadBaselines())?.delete(issueId);
    if (!this.destroyed && this.map.has(issueId)) {
      this.doc.transact(() => this.map.delete(issueId), ORIGIN);
    }
  }

  async review(issueId: string, seen: ReviewRequest): Promise<ReviewResult> {
    const { side } = seen;
    if (!REVIEWABLE_KINDS[side].includes(seen.kind)) return "invalid_side";
    const check = this.compareDrift(issueId, side, seen);
    if (check === "none") return "ok";
    if (check === "changed") return "drift_changed";

    if (side === "spec") {
      const text = this.readLinkedText().get(issueId);
      if (text === undefined) return "drift_changed";
      await this.setSpecBaseline(issueId, text);
      return "ok";
    }

    const baselines = await this.loadBaselines();
    const baseline = baselines?.get(issueId);
    const issue = this.issues.get(issueId);
    if (!baselines || !baseline) return "drift_changed";
    if (issue?.updatedAt.toISOString() !== seen.issueUpdatedAt) {
      return "drift_changed";
    }
    const { title, description } = issue;
    const saved = await this.enqueue(issueId, () =>
      upsertIssueBaseline(this.name, issueId, { title, description }),
    );
    if (!saved) throw new Error(`Couldn't review issue ${issueId}`);
    baseline.issueTitle = title;
    baseline.issueDescription = description;
    baseline.issueBaselinedAt = new Date();
    this.compute(baselines);
    return "ok";
  }

  async setSpecBaseline(issueId: string, text: string) {
    const baselines = await this.loadBaselines();
    const baseline = baselines?.get(issueId);
    if (!baselines || !baseline) {
      throw new Error(`No baseline for issue ${issueId}`);
    }
    const saved = await this.enqueue(issueId, () =>
      upsertSpecBaseline(this.name, issueId, text),
    );
    if (!saved) throw new Error(`Couldn't save the baseline of ${issueId}`);
    baseline.specText = text;
    baseline.specBaselinedAt = new Date();
    baseline.specDivergedAt = null;
    baseline.statusAtDivergence = null;
    this.linkedText = this.readLinkedText();
    this.compute(baselines);
  }

  private readLinkedText(): Map<string, string> {
    return extractLinkedText(this.doc.getXmlFragment(FRAGMENT_NAME));
  }

  compareDrift(
    issueId: string,
    side: DriftSide,
    seen: DriftEntry,
  ): DriftComparison {
    const drift = this.map.get(issueId);
    if (!drift || !SIDE_KINDS[side].includes(drift.kind)) return "none";
    return drift.kind === seen.kind && drift.at === seen.at
      ? "same"
      : "changed";
  }

  async getIssueIds(): Promise<string[]> {
    const baselines = await this.loadBaselines();
    return baselines ? [...baselines.keys()] : [];
  }

  // Returns null when the issue has no drift
  async getDiff(issueId: string): Promise<DriftDiff | null> {
    const drift = this.map.get(issueId);
    const baselines = await this.loadBaselines();
    const baseline = baselines?.get(issueId);
    if (!drift || !baseline) return null;
    return toDiff(drift.kind, baseline, this.issues.get(issueId));
  }

  private compute(baselines: Map<string, DocumentIssue>) {
    const drifts = new Map<string, DriftEntry>();
    for (const [issueId, baseline] of baselines) {
      const issue = this.issues.get(issueId);
      const kind = findKind(baseline, this.linkedText.get(issueId), issue);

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

  private enqueue(
    issueId: string,
    write: () => Promise<void>,
  ): Promise<boolean> {
    const previous = this.writes.get(issueId) ?? Promise.resolve(true);
    const done = previous.then(write).then(
      () => true,
      (err) => {
        console.error(`[drifts] room=${this.name} write failed`, err);
        return false;
      },
    );
    this.writes.set(issueId, done);
    return done;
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

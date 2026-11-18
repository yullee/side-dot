import {
  getDocumentIssues,
  upsertIssueBaseline,
  upsertSpecBaseline,
  type DocumentIssue,
} from "@side-dot/db";

// Never written to a shared map: users may not have access to the issue
export type IssueContent = { title: string; description: string | null };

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

export class RoomDrifts {
  private baselines?: Promise<Map<string, DocumentIssue>>;
  private readonly contents = new Map<string, IssueContent>();

  constructor(private readonly name: string) {}

  // Records the current text of links that have no spec baseline yet
  async recordSpec(linkedText: Map<string, string>) {
    const baselines = await this.loadBaselines();
    if (!baselines) return;

    await Promise.all(
      [...linkedText].map(async ([issueId, text]) => {
        const baseline = getOrCreate(baselines, issueId);
        if (baseline.specText !== null) return;
        baseline.specText = text;
        baseline.specBaselinedAt = new Date();
        try {
          await upsertSpecBaseline(this.name, issueId, text);
        } catch (err) {
          baseline.specText = null;
          baseline.specBaselinedAt = null;
          console.error(`[drifts] room=${this.name} spec baseline failed`, err);
        }
      }),
    );
  }

  // Records fetched issues that have no issue baseline yet
  async recordIssues(issues: (IssueContent & { id: string })[]) {
    for (const { id, title, description } of issues) {
      this.contents.set(id, { title, description });
    }

    const baselines = await this.loadBaselines();
    if (!baselines) return;

    await Promise.all(
      issues.map(async ({ id, title, description }) => {
        const baseline = getOrCreate(baselines, id);
        if (baseline.issueTitle !== null) return;
        baseline.issueTitle = title;
        baseline.issueDescription = description;
        baseline.issueBaselinedAt = new Date();
        try {
          await upsertIssueBaseline(this.name, id, { title, description });
        } catch (err) {
          baseline.issueTitle = null;
          baseline.issueDescription = null;
          baseline.issueBaselinedAt = null;
          console.error(
            `[drifts] room=${this.name} issue baseline failed`,
            err,
          );
        }
      }),
    );
  }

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

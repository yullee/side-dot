import { getPool } from "./pool.ts";

// NULL means no recorded baseline
export type DocumentIssue = {
  issueId: string;
  specText: string | null;
  specBaselinedAt: Date | null;
  issueTitle: string | null;
  issueDescription: string | null;
  issueBaselinedAt: Date | null;
  specDivergedAt: Date | null;
  statusAtDivergence: string | null;
};

export async function getDocumentIssues(
  documentId: string,
): Promise<DocumentIssue[]> {
  const result = await getPool().query<DocumentIssue>(
    `
    SELECT
      issue_id AS "issueId",
      baseline_spec_text AS "specText",
      spec_baselined_at AS "specBaselinedAt",
      baseline_issue_title AS "issueTitle",
      baseline_issue_description AS "issueDescription",
      issue_baselined_at AS "issueBaselinedAt",
      spec_diverged_at AS "specDivergedAt",
      status_at_divergence AS "statusAtDivergence"
    FROM document_issues
    WHERE document_id = $1
    `,
    [documentId],
  );
  return result.rows;
}

export async function upsertSpecBaseline(
  documentId: string,
  issueId: string,
  specText: string,
): Promise<void> {
  await getPool().query(
    `
    INSERT INTO document_issues (
      document_id, issue_id, baseline_spec_text, spec_baselined_at
    )
    VALUES ($1, $2, $3, now())
    ON CONFLICT (document_id, issue_id) DO UPDATE SET
      baseline_spec_text = EXCLUDED.baseline_spec_text,
      spec_baselined_at = EXCLUDED.spec_baselined_at,
      spec_diverged_at = NULL,
      status_at_divergence = NULL
    `,
    [documentId, issueId, specText],
  );
}

export async function upsertIssueBaseline(
  documentId: string,
  issueId: string,
  issue: { title: string; description: string | null },
): Promise<void> {
  await getPool().query(
    `
    INSERT INTO document_issues (
      document_id, issue_id,
      baseline_issue_title, baseline_issue_description, issue_baselined_at
    )
    VALUES ($1, $2, $3, $4, now())
    ON CONFLICT (document_id, issue_id) DO UPDATE SET
      baseline_issue_title = EXCLUDED.baseline_issue_title,
      baseline_issue_description = EXCLUDED.baseline_issue_description,
      issue_baselined_at = EXCLUDED.issue_baselined_at
    `,
    [documentId, issueId, issue.title, issue.description],
  );
}

// Records the divergence only if none has been recorded yet. Pass null to clear it.
export async function updateDivergence(
  documentId: string,
  issueId: string,
  divergence: { at: Date; status: string | null } | null,
): Promise<void> {
  if (!divergence) {
    await getPool().query(
      `
      UPDATE document_issues
      SET spec_diverged_at = NULL, status_at_divergence = NULL
      WHERE document_id = $1 AND issue_id = $2
      `,
      [documentId, issueId],
    );
    return;
  }
  await getPool().query(
    `
    UPDATE document_issues
    SET spec_diverged_at = $3, status_at_divergence = $4
    WHERE document_id = $1 AND issue_id = $2 AND spec_diverged_at IS NULL
    `,
    [documentId, issueId, divergence.at, divergence.status],
  );
}

export async function deleteDocumentIssue(
  documentId: string,
  issueId: string,
): Promise<void> {
  await getPool().query(
    "DELETE FROM document_issues WHERE document_id = $1 AND issue_id = $2",
    [documentId, issueId],
  );
}

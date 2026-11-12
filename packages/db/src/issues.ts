import { getPool } from "./pool.ts";

export type Issue = {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  url: string;
  status: string;
  state: string;
  stateColor: string;
  startedAt: Date | null;
  completedAt: Date | null;
  canceledAt: Date | null;
  updatedAt: Date;
};

export async function upsertIssues(issues: Issue[]): Promise<void> {
  if (issues.length === 0) return;
  await getPool().query(
    `
    INSERT INTO issues (
      id, identifier, title, description, url, status, state,
      state_color, started_at, completed_at, canceled_at, updated_at
    )
    SELECT
      id, identifier, title, description, url, status, state,
      "stateColor", "startedAt", "completedAt", "canceledAt", "updatedAt"
    FROM jsonb_to_recordset($1) AS issue (
      id TEXT,
      identifier TEXT,
      title TEXT,
      description TEXT,
      url TEXT,
      status TEXT,
      state TEXT,
      "stateColor" TEXT,
      "startedAt" TIMESTAMPTZ,
      "completedAt" TIMESTAMPTZ,
      "canceledAt" TIMESTAMPTZ,
      "updatedAt" TIMESTAMPTZ
    )
    ON CONFLICT (id) DO UPDATE SET
      identifier = EXCLUDED.identifier,
      title = EXCLUDED.title,
      description = EXCLUDED.description,
      url = EXCLUDED.url,
      status = EXCLUDED.status,
      state = EXCLUDED.state,
      state_color = EXCLUDED.state_color,
      started_at = EXCLUDED.started_at,
      completed_at = EXCLUDED.completed_at,
      canceled_at = EXCLUDED.canceled_at,
      updated_at = EXCLUDED.updated_at,
      fetched_at = now()
    WHERE issues.updated_at <= EXCLUDED.updated_at
    `,
    [JSON.stringify(issues)],
  );
}

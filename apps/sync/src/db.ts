import { getPool } from "@side-dot/db";

const pool = getPool();

export async function loadDocument(id: string): Promise<Uint8Array | null> {
  const result = await pool.query<{ state: Buffer }>(
    "SELECT state FROM documents WHERE id = $1",
    [id],
  );

  return result.rows[0]?.state ?? null;
}

export async function saveDocument(
  id: string,
  state: Uint8Array,
): Promise<void> {
  await pool.query(
    `
      INSERT INTO documents (id, state, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (id) DO UPDATE SET state = excluded.state, updated_at = now()
    `,
    [id, Buffer.from(state)],
  );
}

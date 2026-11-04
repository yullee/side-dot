import { getPool } from "./pool.ts";

export async function createDocument(state: Uint8Array): Promise<string> {
  const result = await getPool().query<{ id: string }>(
    "INSERT INTO documents (state) VALUES ($1) RETURNING id",
    [Buffer.from(state)],
  );

  return result.rows[0].id;
}

export async function hasDocument(id: string): Promise<boolean> {
  const result = await getPool().query(
    "SELECT 1 FROM documents WHERE id = $1",
    [id],
  );

  return result.rowCount !== null && result.rowCount > 0;
}

export async function loadDocument(id: string): Promise<Uint8Array | null> {
  const result = await getPool().query<{ state: Buffer }>(
    "SELECT state FROM documents WHERE id = $1",
    [id],
  );

  return result.rows[0]?.state ?? null;
}

export async function saveDocument(
  id: string,
  state: Uint8Array,
): Promise<void> {
  await getPool().query(
    `
      INSERT INTO documents (id, state, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (id) DO UPDATE SET state = excluded.state, updated_at = now()
    `,
    [id, Buffer.from(state)],
  );
}

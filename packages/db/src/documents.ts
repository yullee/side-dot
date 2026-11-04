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

// UPDATE only
export async function saveDocument(
  id: string,
  state: Uint8Array,
): Promise<boolean> {
  const result = await getPool().query(
    "UPDATE documents SET state = $2, updated_at = now() WHERE id = $1",
    [id, Buffer.from(state)],
  );

  return result.rowCount !== null && result.rowCount > 0;
}

import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function loadDocument(name: string): Promise<Uint8Array | null> {
  const result = await pool.query<{ state: Buffer }>(
    "SELECT state FROM documents WHERE name = $1",
    [name],
  );

  return result.rows[0]?.state ?? null;
}

export async function saveDocument(
  name: string,
  state: Uint8Array,
): Promise<void> {
  await pool.query(
    `
      INSERT INTO documents (name, state, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (name) DO UPDATE SET state = excluded.state, updated_at = now()
    `,
    [name, Buffer.from(state)],
  );
}

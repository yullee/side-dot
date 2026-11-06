import pg from "pg";

let pool: pg.Pool | undefined;

export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL must be set");
    pool = new pg.Pool({ connectionString });
  }
  return pool;
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
}

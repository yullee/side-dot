import pg from "pg";

let pool: pg.Pool | undefined;

export function getPool() {
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL });
  return pool;
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
}

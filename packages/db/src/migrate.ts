import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";

import { closePool, getPool } from "./pool.ts";

const MIGRATIONS_DIR = fileURLToPath(
  new URL("../migrations/", import.meta.url),
);
const MIGRATION_FILE = /^\d+_.+\.sql$/;
const ADVISORY_LOCK_ID = 7_320_001;

function toVersion(file: string) {
  return file.replace(/\.sql$/, "");
}

async function ensureMigrationsTable(client: PoolClient) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function getAppliedVersions(client: PoolClient) {
  const result = await client.query<{ version: string }>(
    "SELECT version FROM schema_migrations",
  );
  return new Set(result.rows.map((row) => row.version));
}

async function getMigrationFiles() {
  const files = await readdir(MIGRATIONS_DIR);
  return files.filter((file) => MIGRATION_FILE.test(file)).sort();
}

async function applyMigration(client: PoolClient, file: string) {
  const sql = await readFile(MIGRATIONS_DIR + file, "utf8");

  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [
      toVersion(file),
    ]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw new Error(`migration ${file} failed: ${(err as Error).message}`);
  }
}

async function migrate(client: PoolClient) {
  await ensureMigrationsTable(client);
  const applied = await getAppliedVersions(client);
  const pending = (await getMigrationFiles()).filter(
    (file) => !applied.has(toVersion(file)),
  );

  for (const file of pending) {
    await applyMigration(client, file);
    console.log(`[migrate] applied ${toVersion(file)}`);
  }

  console.log(
    pending.length > 0
      ? `[migrate] ${pending.length} migration(s) applied`
      : "[migrate] up to date",
  );
}

async function main() {
  const client = await getPool().connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [ADVISORY_LOCK_ID]);
    await migrate(client);
  } finally {
    await client
      .query("SELECT pg_advisory_unlock($1)", [ADVISORY_LOCK_ID])
      .catch(() => {});
    client.release();
    await closePool();
  }
}

main().catch((err) => {
  console.error(`[migrate] ${(err as Error).message}`);
  process.exit(1);
});

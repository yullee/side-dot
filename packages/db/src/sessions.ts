import { createHash } from "node:crypto";

import { getPool } from "./pool.ts";

export type SessionRecord = {
  userId: string;
  organizationId: string;
  organizationName: string;
  name: string;
  displayName: string;
  avatarUrl: string | null;
  expiresAt: Date;
};

function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

export async function insertSession(
  token: string,
  userId: string,
  expiresAt: Date,
): Promise<void> {
  await getPool().query(
    "INSERT INTO sessions (id_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [hashToken(token), userId, expiresAt],
  );
}

export async function getSessionByToken(
  token: string,
): Promise<SessionRecord | null> {
  const result = await getPool().query<SessionRecord>(
    `
    SELECT
      users.id AS "userId",
      organizations.id AS "organizationId",
      organizations.name AS "organizationName",
      users.name,
      users.display_name AS "displayName",
      users.avatar_url AS "avatarUrl",
      sessions.expires_at AS "expiresAt"
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    JOIN organizations ON organizations.id = users.organization_id
    WHERE sessions.id_hash = $1
    `,
    [hashToken(token)],
  );

  return result.rows[0] ?? null;
}

export async function deleteSession(token: string): Promise<void> {
  await getPool().query("DELETE FROM sessions WHERE id_hash = $1", [
    hashToken(token),
  ]);
}

export async function deleteUserSessions(userId: string): Promise<void> {
  await getPool().query("DELETE FROM sessions WHERE user_id = $1", [userId]);
}

export async function deleteExpiredSessions(): Promise<void> {
  await getPool().query("DELETE FROM sessions WHERE expires_at <= now()");
}

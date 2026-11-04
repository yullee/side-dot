import { getPool } from "./pool.ts";
import { currentKeyVersion, decryptToken, encryptToken } from "./tokens.ts";

export type User = {
  id: string;
  organizationId: string;
  name: string;
  displayName: string;
  avatarUrl: string | null;
};

export type UserTokens = {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  scope: string;
};

// Same key version for both tokens
export async function upsertUserWithTokens(
  user: User,
  tokens: UserTokens,
): Promise<void> {
  const version = currentKeyVersion();
  const accessToken = encryptToken(tokens.accessToken, version);
  const refreshToken =
    tokens.refreshToken === null
      ? null
      : encryptToken(tokens.refreshToken, version);

  await getPool().query(
    `
    INSERT INTO users (
      id, organization_id, name, display_name, avatar_url,
      access_token_encrypted, refresh_token_encrypted, access_token_expires_at,
      scope, token_key_version
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (id) DO UPDATE SET
      organization_id = EXCLUDED.organization_id,
      name = EXCLUDED.name,
      display_name = EXCLUDED.display_name,
      avatar_url = EXCLUDED.avatar_url,
      access_token_encrypted = EXCLUDED.access_token_encrypted,
      refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
      access_token_expires_at = EXCLUDED.access_token_expires_at,
      scope = EXCLUDED.scope,
      token_key_version = EXCLUDED.token_key_version,
      updated_at = now()
    `,
    [
      user.id,
      user.organizationId,
      user.name,
      user.displayName,
      user.avatarUrl,
      accessToken,
      refreshToken,
      tokens.accessTokenExpiresAt,
      tokens.scope,
      version,
    ],
  );
}

// No tokens; safe to return to client
export async function getUser(id: string): Promise<User | null> {
  const result = await getPool().query<User>(
    `
    SELECT
      id,
      organization_id AS "organizationId",
      name,
      display_name AS "displayName",
      avatar_url AS "avatarUrl"
    FROM users
    WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

// Decrypted tokens; never return to client
export async function getUserTokens(id: string): Promise<UserTokens | null> {
  const result = await getPool().query<{
    access_token_encrypted: Buffer;
    refresh_token_encrypted: Buffer | null;
    access_token_expires_at: Date | null;
    scope: string;
    token_key_version: number;
  }>(
    `
    SELECT
      access_token_encrypted,
      refresh_token_encrypted,
      access_token_expires_at,
      scope,
      token_key_version
    FROM users
    WHERE id = $1
    `,
    [id],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    accessToken: decryptToken(
      row.access_token_encrypted,
      row.token_key_version,
    ),
    refreshToken:
      row.refresh_token_encrypted === null
        ? null
        : decryptToken(row.refresh_token_encrypted, row.token_key_version),
    accessTokenExpiresAt: row.access_token_expires_at,
    scope: row.scope,
  };
}

// Decrypted Linear tokens; exported only from "@side-dot/db/tokens"
import { getPool } from "./pool.ts";
import { deleteUserSessions } from "./sessions.ts";
import { currentKeyVersion, decryptToken, encryptToken } from "./tokens.ts";
import type { User } from "./users.ts";

export type UserTokens = {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  scope: string;
};

// Same key version for both tokens
export async function upsertUser(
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

type EncryptedTokens = {
  access_token_encrypted: Buffer;
  refresh_token_encrypted: Buffer | null;
  access_token_expires_at: Date | null;
  scope: string;
  token_key_version: number;
};

// Decrypted tokens; never return to client
export async function getUserTokens(id: string): Promise<UserTokens | null> {
  const row = await selectEncryptedTokens(id);
  return row ? decryptTokens(row) : null;
}

async function selectEncryptedTokens(
  id: string,
): Promise<EncryptedTokens | null> {
  const result = await getPool().query<EncryptedTokens>(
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

  return result.rows[0] ?? null;
}

function decryptTokens(row: EncryptedTokens): UserTokens {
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

export async function updateUserTokens(
  id: string,
  tokens: UserTokens,
): Promise<void> {
  const version = currentKeyVersion();
  await getPool().query(
    `
    UPDATE users SET
      access_token_encrypted = $2,
      refresh_token_encrypted = $3,
      access_token_expires_at = $4,
      scope = $5,
      token_key_version = $6,
      updated_at = now()
    WHERE id = $1
    `,
    [
      id,
      encryptToken(tokens.accessToken, version),
      tokens.refreshToken === null
        ? null
        : encryptToken(tokens.refreshToken, version),
      tokens.accessTokenExpiresAt,
      tokens.scope,
      version,
    ],
  );
}

// Linear OAuth: https://linear.app/developers/oauth-2-0-authentication
const TOKEN_URL = "https://api.linear.app/oauth/token";
const REFRESH_BEFORE_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes

export type AccessTokenResult =
  | { ok: true; token: string; scope: string }
  | {
      ok: false;
      reason:
        | "no_user"
        | "decrypt_failed"
        | "no_refresh_token"
        | "refresh_rejected"
        | "refresh_failed";
    };

type Failure = Extract<AccessTokenResult, { ok: false }>;

export function hasScope(scope: string, name: string): boolean {
  return scope.split(/[\s,]+/).includes(name);
}

const refreshing = new Map<string, Promise<AccessTokenResult>>();

function fail(userId: string, reason: Failure["reason"]): Failure {
  console.warn(`[linear] token ${reason} user=${userId}`);
  return { ok: false, reason };
}

function getClientCredentials() {
  const clientId = process.env.LINEAR_CLIENT_ID;
  const clientSecret = process.env.LINEAR_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

// Returns the access token when it expires within 2 minutes
export async function getValidAccessToken(
  userId: string,
): Promise<AccessTokenResult> {
  const row = await selectEncryptedTokens(userId);
  if (!row) return fail(userId, "no_user");

  let tokens: UserTokens;
  try {
    tokens = decryptTokens(row);
  } catch {
    return fail(userId, "decrypt_failed");
  }

  const expiresAt = tokens.accessTokenExpiresAt;
  if (
    !expiresAt ||
    expiresAt.getTime() - Date.now() > REFRESH_BEFORE_EXPIRY_MS
  ) {
    return { ok: true, token: tokens.accessToken, scope: tokens.scope };
  }
  if (!tokens.refreshToken) return fail(userId, "no_refresh_token");

  const pending = refreshing.get(userId);
  if (pending) return pending;

  const refresh = refreshTokens(userId, tokens).finally(() => {
    refreshing.delete(userId);
  });
  refreshing.set(userId, refresh);
  return refresh;
}

async function refreshTokens(
  userId: string,
  current: UserTokens,
): Promise<AccessTokenResult> {
  const credentials = getClientCredentials();
  if (!credentials) {
    console.error(
      "[linear] LINEAR_CLIENT_ID and LINEAR_CLIENT_SECRET must be set",
    );
    return fail(userId, "refresh_failed");
  }

  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: current.refreshToken!,
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
      }),
    });
  } catch {
    return fail(userId, "refresh_failed");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    if (response.status === 400 && body?.error === "invalid_grant") {
      await deleteUserSessions(userId).catch(() => {
        console.error(`[linear] deleting sessions failed user=${userId}`);
      });
      return fail(userId, "refresh_rejected");
    }
    console.warn(`[linear] token refresh status=${response.status}`);
    return fail(userId, "refresh_failed");
  }

  let next: UserTokens;
  try {
    const body = (await response.json()) as {
      access_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
      scope?: unknown;
    };
    if (typeof body.access_token !== "string") throw new Error();
    next = {
      accessToken: body.access_token,
      refreshToken:
        typeof body.refresh_token === "string"
          ? body.refresh_token
          : current.refreshToken,
      accessTokenExpiresAt:
        typeof body.expires_in === "number"
          ? new Date(Date.now() + body.expires_in * 1000)
          : null,
      scope: Array.isArray(body.scope)
        ? body.scope.join(" ")
        : typeof body.scope === "string"
          ? body.scope
          : current.scope,
    };
  } catch {
    return fail(userId, "refresh_failed");
  }

  try {
    await updateUserTokens(userId, next);
  } catch {
    return fail(userId, "refresh_failed");
  }
  return { ok: true, token: next.accessToken, scope: next.scope };
}

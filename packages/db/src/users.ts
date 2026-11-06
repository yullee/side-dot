import { getPool } from "./pool.ts";

export type User = {
  id: string;
  organizationId: string;
  name: string;
  displayName: string;
  avatarUrl: string | null;
};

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

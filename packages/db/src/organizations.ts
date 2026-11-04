import { getPool } from "./pool.ts";

export type Organization = {
  id: string;
  name: string;
  urlKey: string;
};

export async function upsertOrganization(org: Organization): Promise<void> {
  await getPool().query(
    `
    INSERT INTO organizations (id, name, url_key)
    VALUES ($1, $2, $3)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      url_key = EXCLUDED.url_key,
      updated_at = now()
    `,
    [org.id, org.name, org.urlKey],
  );
}

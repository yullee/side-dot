import { getPool } from "./pool.ts";

export type DocumentSummary = {
  id: string;
  title: string;
  editedAt: Date;
  ownerName: string;
  ownerAvatarUrl: string | null;
  editorName: string;
  editorAvatarUrl: string | null;
  issueIds: string[];
};

const SELECT_DOCUMENT_SUMMARY = `
  SELECT
    documents.id,
    documents.title,
    documents.edited_at AS "editedAt",
    owners.name AS "ownerName",
    owners.avatar_url AS "ownerAvatarUrl",
    editors.name AS "editorName",
    editors.avatar_url AS "editorAvatarUrl",
    ARRAY(
      SELECT issue_id
      FROM document_issues
      WHERE document_issues.document_id = documents.id
      ORDER BY linked_at
    ) AS "issueIds"
  FROM documents
  JOIN users owners ON owners.id = documents.owner_id
  JOIN users editors ON editors.id = documents.edited_by
`;

export async function insertDocument(
  state: Uint8Array,
  owner: { ownerId: string; organizationId: string },
): Promise<string> {
  const result = await getPool().query<{ id: string }>(
    `
    INSERT INTO documents (state, owner_id, organization_id, edited_by)
    VALUES ($1, $2, $3, $2)
    RETURNING id
    `,
    [Buffer.from(state), owner.ownerId, owner.organizationId],
  );

  return result.rows[0].id;
}

// Only returns the document in organizationId
export async function getDocument(
  id: string,
  organizationId: string,
): Promise<DocumentSummary | null> {
  const result = await getPool().query<DocumentSummary>(
    `${SELECT_DOCUMENT_SUMMARY}
    WHERE documents.id = $1 AND documents.organization_id = $2`,
    [id, organizationId],
  );

  return result.rows[0] ?? null;
}

export async function getDocuments(
  organizationId: string,
): Promise<DocumentSummary[]> {
  const result = await getPool().query<DocumentSummary>(
    `${SELECT_DOCUMENT_SUMMARY}
    WHERE documents.organization_id = $1
    ORDER BY documents.edited_at DESC`,
    [organizationId],
  );

  return result.rows;
}

export async function getDocumentOrganizationId(
  id: string,
): Promise<string | null> {
  const result = await getPool().query<{ organization_id: string }>(
    "SELECT organization_id FROM documents WHERE id = $1",
    [id],
  );

  return result.rows[0]?.organization_id ?? null;
}

export async function getDocumentOwnerId(id: string): Promise<string | null> {
  const result = await getPool().query<{ owner_id: string }>(
    "SELECT owner_id FROM documents WHERE id = $1",
    [id],
  );

  return result.rows[0]?.owner_id ?? null;
}

export async function getDocumentState(id: string): Promise<Uint8Array | null> {
  const result = await getPool().query<{ state: Buffer }>(
    "SELECT state FROM documents WHERE id = $1",
    [id],
  );

  return result.rows[0]?.state ?? null;
}

// UPDATE only
export async function updateDocumentState(
  id: string,
  update: {
    state: Uint8Array;
    title: string;
    issueIds: string[];
    edit?: { userId: string; at: Date };
  },
): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `
      UPDATE documents
      SET
        state = $2,
        title = $3,
        updated_at = now(),
        edited_at = COALESCE($4, edited_at),
        edited_by = COALESCE($5, edited_by)
      WHERE id = $1
      `,
      [
        id,
        Buffer.from(update.state),
        update.title,
        update.edit?.at ?? null,
        update.edit?.userId ?? null,
      ],
    );
    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      return false;
    }

    await client.query(
      `
      DELETE FROM document_issues
      WHERE document_id = $1 AND NOT (issue_id = ANY($2))
      `,
      [id, update.issueIds],
    );
    await client.query(
      `
      INSERT INTO document_issues (document_id, issue_id)
      SELECT $1, unnest($2::text[])
      ON CONFLICT DO NOTHING
      `,
      [id, update.issueIds],
    );
    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

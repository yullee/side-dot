import { getPool } from "./pool.ts";

export type DocumentSummary = {
  id: string;
  title: string;
  editedAt: Date;
  ownerName: string;
  ownerAvatarUrl: string | null;
  editorName: string;
  editorAvatarUrl: string | null;
};

const SELECT_DOCUMENT_SUMMARY = `
  SELECT
    documents.id,
    documents.title,
    documents.edited_at AS "editedAt",
    owners.name AS "ownerName",
    owners.avatar_url AS "ownerAvatarUrl",
    editors.name AS "editorName",
    editors.avatar_url AS "editorAvatarUrl"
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
  state: Uint8Array,
  title: string,
  edit?: { userId: string; at: Date },
): Promise<boolean> {
  const result = await getPool().query(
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
    [id, Buffer.from(state), title, edit?.at ?? null, edit?.userId ?? null],
  );

  return result.rowCount !== null && result.rowCount > 0;
}

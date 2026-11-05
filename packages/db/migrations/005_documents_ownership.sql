-- DELETE all documents since none of them has an owner
DELETE FROM documents;

ALTER TABLE documents ADD COLUMN owner_id TEXT NOT NULL REFERENCES users (id);
ALTER TABLE documents ADD COLUMN organization_id TEXT NOT NULL REFERENCES organizations (id);
ALTER TABLE documents ADD COLUMN title TEXT NOT NULL DEFAULT 'Untitled';

CREATE INDEX documents_organization_id_updated_at_idx ON documents (organization_id, updated_at DESC);

ALTER TABLE documents ADD COLUMN edited_at TIMESTAMPTZ;
ALTER TABLE documents ADD COLUMN edited_by TEXT REFERENCES users (id);

UPDATE documents SET edited_at = updated_at, edited_by = owner_id;

ALTER TABLE documents ALTER COLUMN edited_at SET NOT NULL;
ALTER TABLE documents ALTER COLUMN edited_at SET DEFAULT now();
ALTER TABLE documents ALTER COLUMN edited_by SET NOT NULL;

DROP INDEX documents_organization_id_updated_at_idx;
CREATE INDEX documents_organization_id_edited_at_idx ON documents (organization_id, edited_at DESC);

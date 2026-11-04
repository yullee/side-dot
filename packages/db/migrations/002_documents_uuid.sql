ALTER TABLE documents DROP CONSTRAINT documents_pkey;

ALTER TABLE documents ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE documents ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE documents ADD PRIMARY KEY (id);

ALTER TABLE documents DROP COLUMN name;

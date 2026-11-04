CREATE TABLE users (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations (id),
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    access_token_encrypted BYTEA NOT NULL,
    refresh_token_encrypted BYTEA,
    access_token_expires_at TIMESTAMPTZ,
    scope TEXT NOT NULL,
    token_key_version INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX users_organization_id_idx ON users (organization_id);

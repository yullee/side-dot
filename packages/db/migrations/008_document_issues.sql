CREATE TABLE document_issues (
    document_id UUID NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    issue_id TEXT NOT NULL,
    linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (document_id, issue_id)
);

CREATE INDEX document_issues_issue_id_idx ON document_issues (issue_id);

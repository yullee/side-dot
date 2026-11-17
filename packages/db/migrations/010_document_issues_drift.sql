ALTER TABLE document_issues
    ADD COLUMN baseline_spec_text TEXT,
    ADD COLUMN spec_baselined_at TIMESTAMPTZ,
    ADD COLUMN baseline_issue_title TEXT,
    ADD COLUMN baseline_issue_description TEXT,
    ADD COLUMN issue_baselined_at TIMESTAMPTZ,
    ADD COLUMN spec_diverged_at TIMESTAMPTZ,
    ADD COLUMN status_at_divergence TEXT;

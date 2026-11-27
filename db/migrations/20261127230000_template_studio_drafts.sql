-- Template role placeholders are never sendable envelopes.
ALTER TABLE envelopes ADD COLUMN is_template_draft boolean NOT NULL DEFAULT false;
ALTER TABLE envelopes ADD CONSTRAINT envelopes_template_draft_only
  CHECK (NOT is_template_draft OR status = 'draft');

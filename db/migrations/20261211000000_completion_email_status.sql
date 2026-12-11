-- Delivery receipts are operational data and are separate from sealed evidence.
-- Existing envelopes have no recipient outcomes to infer.
alter table public.envelopes
  add column completion_email_status jsonb not null default '{}'::jsonb
  check (jsonb_typeof(completion_email_status) = 'object');

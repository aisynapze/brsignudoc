-- Freeze the disclosure presented to recipients at send time. Old envelopes
-- remain NULL: their historical legal terms must never be reconstructed as
-- if they were a new Brazilian policy.
alter table public.envelopes
  add column if not exists disclosure_snapshot jsonb
    check (disclosure_snapshot is null or jsonb_typeof(disclosure_snapshot) = 'object');

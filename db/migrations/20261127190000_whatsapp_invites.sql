-- Additive and disabled by default. No backfill or change to email delivery.
alter table public.signers
  add column if not exists whatsapp_recipient_revision bigint not null default 0 check (whatsapp_recipient_revision >= 0),
  add column if not exists whatsapp_phone text,
  add column if not exists whatsapp_opt_in_at bigint,
  add column if not exists whatsapp_opt_in_source text;
alter table public.signers
  add constraint signers_whatsapp_phone_valid
    check (whatsapp_phone is null or whatsapp_phone ~ '^\+55[0-9]{2}9[0-9]{8}$'),
  add constraint signers_whatsapp_permission_valid
    check (
      (whatsapp_opt_in_at is null and whatsapp_opt_in_source is null)
      or (whatsapp_phone is not null and whatsapp_opt_in_at is not null
          and whatsapp_opt_in_at > 0 and whatsapp_opt_in_source is not null
          and whatsapp_opt_in_source = 'sender_attestation' and role <> 'cc')
    );

create table if not exists public.whatsapp_invitation_attempts (
  id text primary key,
  signer_id text not null references public.signers(id) on delete cascade,
  recipient_revision bigint not null check (recipient_revision >= 0),
  purpose text not null check (purpose in ('initial','next_step','correction','manual_reminder')),
  waba_id text not null check (waba_id ~ '^[0-9]{1,32}$'),
  phone_number_id text not null check (phone_number_id ~ '^[0-9]{1,32}$'),
  attempted_at bigint not null check (attempted_at > 0),
  updated_at bigint not null check (updated_at >= attempted_at),
  -- Unknown is the conservative initial state, including interrupted sends.
  outcome text not null check (outcome in ('accepted','failed','unknown')),
  finalized boolean not null default false,
  reason_code text check (reason_code is null or reason_code ~ '^[a-z0-9_]{1,64}$'),
  unique (id, waba_id, phone_number_id)
);
create index if not exists whatsapp_attempts_signer_latest_idx
  on public.whatsapp_invitation_attempts (signer_id, attempted_at desc, id desc);

-- A single correlation registry: the row is either an early receipt or
-- attached to exactly one attempt. Handoff never copies/deletes receipts.
-- No phone, URL, raw token, message content or raw provider body.
create table if not exists public.whatsapp_receipt_correlations (
  waba_id text not null check (waba_id ~ '^[0-9]{1,32}$'),
  phone_number_id text not null check (phone_number_id ~ '^[0-9]{1,32}$'),
  provider_message_id text not null check (char_length(provider_message_id) between 7 and 514),
  attempt_id text unique,
  first_seen_at bigint not null check (first_seen_at > 0),
  expires_at bigint,
  sent_at bigint check (sent_at > 0),
  delivered_at bigint check (delivered_at > 0),
  read_at bigint check (read_at > 0),
  failed_at bigint check (failed_at > 0),
  failure_code text check (failure_code is null or failure_code ~ '^[0-9]{1,9}$'),
  primary key (waba_id, phone_number_id, provider_message_id),
  foreign key (attempt_id, waba_id, phone_number_id)
    references public.whatsapp_invitation_attempts(id, waba_id, phone_number_id)
    on delete cascade,
  check ((attempt_id is null and expires_at is not null and expires_at > first_seen_at)
         or (attempt_id is not null and expires_at is null)),
  check (failure_code is null or failed_at is not null)
);
create index if not exists whatsapp_receipt_expiry_idx
  on public.whatsapp_receipt_correlations (expires_at) where attempt_id is null;

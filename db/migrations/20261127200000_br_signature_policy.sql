-- No backfill: NULL means the existing legacy assurance contract.
alter table public.envelopes
  add column if not exists signature_policy text;
alter table public.envelopes
  add constraint envelopes_br_signature_policy_check
    check (signature_policy is null or
      (signature_policy = 'br_simple_v1' and signature_level = 'simple' and signature_provider is null) or
      (signature_policy = 'icp_brasil_pades_v1' and signature_level = 'qualified'
       and signature_provider is not null and signature_provider not in ('csc','eideasy')));
alter table public.provider_signing_sessions
  add column if not exists signature_policy text;
alter table public.provider_signing_sessions
  add constraint provider_sessions_br_policy_check
    check (signature_policy is null or
      (signature_policy = 'icp_brasil_pades_v1' and level = 'qualified'
       and provider not in ('csc','eideasy')));

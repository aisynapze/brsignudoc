-- Operational invitation outcome only. Delivery receipts do not enter the chain.
alter table public.audit_events drop constraint if exists audit_events_event_check;
alter table public.audit_events add constraint audit_events_event_check check (event in (
  'created','sent','viewed','consented','verified','verification_failed','signed','declined',
  'reminded_manual','email_sent','completed','voided','deadline_changed','expired',
  'reminded_auto','reauthentication_failed','copied','signer_corrected','approved','rejected',
  'whatsapp_invitation_outcome'
));

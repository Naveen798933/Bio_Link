-- Python Mama V3 — Email Delivery Observability & Status Lifecycle
-- Additive migration on top of 001–004. Does NOT alter or delete existing rows.

alter table public.email_outbox
  drop constraint if exists email_outbox_status_check;

alter table public.email_outbox
  add constraint email_outbox_status_check
  check (status in ('queued', 'sent', 'delivered', 'bounced', 'failed', 'disabled'));

alter table public.email_outbox
  add column if not exists provider_response jsonb not null default '{}'::jsonb,
  add column if not exists delivered_at timestamptz,
  add column if not exists bounced_at timestamptz;

create index if not exists idx_email_outbox_provider_msg_id
  on public.email_outbox(provider_message_id)
  where provider_message_id is not null;

create index if not exists idx_email_delivery_logs_outbox
  on public.email_delivery_logs(outbox_id, created_at desc);

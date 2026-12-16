-- Python Mama V3 — Additive & Hardened Row Level Security Policies
-- Uses private.v3_has_any_role(text[]) created in 002_v3_course_certificates_email.sql.
-- Ensure schema `private` is NOT added to Supabase PostgREST Exposed Schemas.

-- Defensive guard if 003 is run standalone after user created private.v3_has_any_role
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

create or replace function private.v3_has_any_role(required_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = any(required_roles)
  );
$$;

revoke all on function private.v3_has_any_role(text[]) from public;
grant execute on function private.v3_has_any_role(text[]) to authenticated, anon, service_role;

-- =====================================================================
-- 1. Harden user_roles & Sensitive Assessment Tables (Privilege Escalation Defense)
-- =====================================================================
alter table public.user_roles enable row level security;
revoke insert, update, delete on table public.user_roles from anon, authenticated, public;

drop policy if exists "Users view own roles" on public.user_roles;
create policy "Users view own roles" on public.user_roles
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

-- Protect answer keys and raw Grand Test attempt records from direct Data API tampering/reading
revoke all on table public.question_answer_keys from anon, authenticated, public;
revoke insert, update, delete on table public.grand_test_attempts from anon, authenticated, public;
revoke insert, update, delete on table public.grand_test_results from anon, authenticated, public;
revoke insert, update, delete on table public.official_daily_completions from anon, authenticated, public;
revoke insert, update, delete on table public.course_point_transactions from anon, authenticated, public;
revoke insert, update, delete on table public.certificate_issuances from anon, authenticated, public;
revoke insert, update, delete on table public.certificate_transcripts from anon, authenticated, public;
revoke delete on table public.certificate_correction_requests from anon, authenticated, public;

-- =====================================================================
-- 2. Enable RLS on all new V3 tables
-- =====================================================================
alter table public.courses enable row level security;
alter table public.official_daily_completions enable row level security;
alter table public.course_point_transactions enable row level security;
alter table public.grand_test_definitions enable row level security;
alter table public.grand_test_attempts enable row level security;
alter table public.grand_test_results enable row level security;
alter table public.certificate_templates enable row level security;
alter table public.certificate_template_versions enable row level security;
alter table public.certificate_issuances enable row level security;
alter table public.certificate_transcripts enable row level security;
alter table public.certificate_correction_requests enable row level security;
alter table public.email_templates enable row level security;
alter table public.email_outbox enable row level security;
alter table public.email_delivery_logs enable row level security;
alter table public.email_webhook_events enable row level security;
alter table public.media_assets enable row level security;
alter table public.announcements enable row level security;
alter table public.publication_schedules enable row level security;

-- =====================================================================
-- 3. V3 RLS Policies using private.v3_has_any_role(text[])
-- =====================================================================

-- Public readable course catalog & published grand test definitions
drop policy if exists courses_public_read on public.courses;
create policy courses_public_read on public.courses
  for select using (status = 'published' or private.v3_has_any_role(array['super_admin']));

drop policy if exists grand_test_defs_public_read on public.grand_test_definitions;
create policy grand_test_defs_public_read on public.grand_test_definitions
  for select using (status = 'published' or private.v3_has_any_role(array['super_admin']));

-- Official daily completions & course point transactions: student reads own; super_admin reads all; writes server-only
drop policy if exists official_completions_own_read on public.official_daily_completions;
create policy official_completions_own_read on public.official_daily_completions
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

drop policy if exists course_points_own_read on public.course_point_transactions;
create policy course_points_own_read on public.course_point_transactions
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

-- Grand test attempts hold raw selected_questions payloads: restrict direct Data API reads to super_admin only
-- Students interact strictly through sanitized backend Express endpoints (/api/grand-test/*)
drop policy if exists grand_test_attempts_own_read on public.grand_test_attempts;
drop policy if exists grand_test_attempts_admin_only_read on public.grand_test_attempts;
create policy grand_test_attempts_admin_only_read on public.grand_test_attempts
  for select using (private.v3_has_any_role(array['super_admin']));

-- Grand test results: student reads own; super_admin reads all
drop policy if exists grand_test_results_own_read on public.grand_test_results;
create policy grand_test_results_own_read on public.grand_test_results
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

-- Certificate templates: active templates readable; super_admin manages
drop policy if exists cert_templates_read on public.certificate_templates;
create policy cert_templates_read on public.certificate_templates
  for select using (is_active = true or private.v3_has_any_role(array['super_admin']));

drop policy if exists cert_template_versions_admin on public.certificate_template_versions;
create policy cert_template_versions_admin on public.certificate_template_versions
  for select using (private.v3_has_any_role(array['super_admin']));

-- Certificate issuances & transcripts: owner or super_admin; public verification goes through sanitized backend API
drop policy if exists cert_issuances_own_read on public.certificate_issuances;
create policy cert_issuances_own_read on public.certificate_issuances
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

drop policy if exists cert_transcripts_own_read on public.certificate_transcripts;
create policy cert_transcripts_own_read on public.certificate_transcripts
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

-- Correction requests: student reads & inserts strictly own pending request; only super_admin approves/rejects
drop policy if exists cert_corrections_own_read on public.certificate_correction_requests;
create policy cert_corrections_own_read on public.certificate_correction_requests
  for select using (user_id = auth.uid() or private.v3_has_any_role(array['super_admin']));

drop policy if exists cert_corrections_own_insert on public.certificate_correction_requests;
create policy cert_corrections_own_insert on public.certificate_correction_requests
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and admin_notes is null
    and (
      issuance_id is null
      or exists (
        select 1
        from public.certificate_issuances ci
        where ci.id = issuance_id
          and ci.user_id = auth.uid()
      )
    )
  );

drop policy if exists cert_corrections_super_admin_update on public.certificate_correction_requests;
create policy cert_corrections_super_admin_update on public.certificate_correction_requests
  for update
  using (private.v3_has_any_role(array['super_admin']))
  with check (private.v3_has_any_role(array['super_admin']));

-- Email management, media library & schedules: super_admin only
drop policy if exists email_templates_admin on public.email_templates;
create policy email_templates_admin on public.email_templates
  for all
  using (private.v3_has_any_role(array['super_admin']))
  with check (private.v3_has_any_role(array['super_admin']));

drop policy if exists email_outbox_admin on public.email_outbox;
create policy email_outbox_admin on public.email_outbox
  for select using (private.v3_has_any_role(array['super_admin']));

drop policy if exists email_delivery_logs_admin on public.email_delivery_logs;
create policy email_delivery_logs_admin on public.email_delivery_logs
  for select using (private.v3_has_any_role(array['super_admin']));

drop policy if exists email_webhooks_admin on public.email_webhook_events;
create policy email_webhooks_admin on public.email_webhook_events
  for select using (private.v3_has_any_role(array['super_admin']));

drop policy if exists media_assets_admin on public.media_assets;
create policy media_assets_admin on public.media_assets
  for select using (private.v3_has_any_role(array['super_admin']));

drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read on public.announcements
  for select using (is_active = true or private.v3_has_any_role(array['super_admin']));

drop policy if exists schedules_admin on public.publication_schedules;
create policy schedules_admin on public.publication_schedules
  for select using (private.v3_has_any_role(array['super_admin']));

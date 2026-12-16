-- Python Mama V3 — Additive Super Admin Certificate Override Migration
-- Safe to apply on top of 001 + 002 + 003 without altering or deleting existing rows.

-- =====================================================================
-- 1. Extend certificate_issuances cleanly (public-safe display metadata)
-- =====================================================================
alter table public.certificate_issuances
  add column if not exists issuance_type text not null default 'course_completion'
    check (issuance_type in ('course_completion', 'admin_special_award')),
  add column if not exists award_title text not null default '100 Days of Python Completion',
  add column if not exists assessment_applicable boolean not null default true,
  add column if not exists reveal_seen_at timestamptz;

-- Allow custom manual points (0..1000) and optional non-Grand-Test scores on issuance snapshot
-- Never touches official_daily_completions, grand_test_results, xp_transactions, or leaderboard tables.

-- =====================================================================
-- 2. Email Idempotency Key (Prevent duplicate certificate emails)
-- =====================================================================
alter table public.email_outbox
  add column if not exists idempotency_key text;

create unique index if not exists idx_email_outbox_idempotency
  on public.email_outbox(idempotency_key)
  where idempotency_key is not null;

-- =====================================================================
-- 3. Confidential Super Admin Certificate Override Audit Ledger
--    Stores internal_admin_reason and admin_user_id separately from
--    student-visible certificate_issuances rows so internal notes
--    are NEVER exposed via student queries or public verification.
-- =====================================================================
create table if not exists public.certificate_override_audit (
  id uuid primary key default gen_random_uuid(),
  issuance_id uuid references public.certificate_issuances(id) on delete set null,
  student_user_id uuid not null references public.profiles(id) on delete cascade,
  admin_user_id uuid not null references public.profiles(id) on delete cascade,
  action_type text not null check (action_type in ('issue', 'reissue', 'revoke', 'correct')),
  course_id text not null default '100-days-of-python',
  award_title text not null,
  badge_tier text check (badge_tier in ('bronze', 'silver', 'gold', 'platinum')),
  awarded_points int not null default 0 check (awarded_points between 0 and 1000),
  assessment_applicable boolean not null default false,
  manual_assessment_marks int,
  manual_assessment_max int,
  manual_assessment_percentage numeric(5,2),
  internal_admin_reason text not null,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cert_override_audit_student
  on public.certificate_override_audit(student_user_id, created_at desc);

-- Lock confidential audit ledger strictly to super_admin / backend service_role
alter table public.certificate_override_audit enable row level security;
revoke all on table public.certificate_override_audit from anon, authenticated, public;

drop policy if exists cert_override_audit_super_admin_only on public.certificate_override_audit;
create policy cert_override_audit_super_admin_only on public.certificate_override_audit
  for select using (private.v3_has_any_role(array['super_admin']));

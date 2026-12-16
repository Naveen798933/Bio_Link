-- Python Mama V3 — Additive Database Migration
-- Safe to run on top of existing V2 Supabase schema (001_initial_schema.sql).
-- Never drops, truncates, or resets existing production data.

-- =====================================================================
-- 0. Private Security Schema & Role Helper (Not Exposed via Data API)
-- =====================================================================
create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;
grant usage on schema private to authenticated;
grant usage on schema private to anon;
grant usage on schema private to service_role;

alter default privileges in schema private
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema private
  revoke all on functions from public, anon, authenticated;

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
-- 1. Profiles & Notes V3 Additive Columns
-- =====================================================================
alter table public.profiles
  add column if not exists certificate_name text,
  add column if not exists certificate_name_confirmed_at timestamptz,
  add column if not exists communication_prefs jsonb not null default '{"emailCertificates": true, "emailReminders": true, "emailAnnouncements": false}'::jsonb;

alter table public.notes
  add column if not exists learning_objectives jsonb not null default '[]'::jsonb,
  add column if not exists lesson_explanation text,
  add column if not exists instagram_reel_url text,
  add column if not exists instagram_post_url text,
  add column if not exists youtube_short_url text,
  add column if not exists youtube_video_url text,
  add column if not exists additional_reference_url text,
  add column if not exists scheduled_publish_at timestamptz;

alter table public.quiz_definitions
  add column if not exists course_id text not null default '100-days-of-python',
  add column if not exists scheduled_publish_at timestamptz;

-- =====================================================================
-- 2. Courses Catalog
-- =====================================================================
create table if not exists public.courses (
  id text primary key,
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  total_days int not null default 100,
  max_points_per_day int not null default 10,
  max_course_points int not null default 1000,
  min_pass_per_day int not null default 6,
  min_unlock_course_points int not null default 600,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.courses (id, slug, title, subtitle, total_days, max_points_per_day, max_course_points, min_pass_per_day, min_unlock_course_points, status)
values (
  '100-days-of-python',
  '100-days-of-python',
  '100 Days of Python',
  'Learn. Practice. Get Hired. Official 100-day Python curriculum with daily 10-point mastery assessments and verified certification.',
  100,
  10,
  1000,
  6,
  600,
  'published'
)
on conflict (id) do nothing;

-- =====================================================================
-- 3. Official Daily Quiz Completions & Course Point Ledger (Locked Scores)
-- =====================================================================
create table if not exists public.official_daily_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  day_number int not null check (day_number between 1 and 100),
  passing_attempt_id uuid references public.quiz_attempts(id) on delete set null,
  official_score int not null check (official_score between 6 and 10),
  max_score int not null default 10 check (max_score = 10),
  locked_at timestamptz not null default now(),
  correction_note text,
  updated_by uuid references public.profiles(id) on delete set null,
  unique (user_id, course_id, day_number)
);

create index if not exists idx_official_completions_user_course
  on public.official_daily_completions(user_id, course_id, day_number);

create table if not exists public.course_point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  day_number int not null check (day_number between 1 and 100),
  attempt_id uuid references public.quiz_attempts(id) on delete set null,
  points int not null check (points between 0 and 10),
  source text not null check (source in ('official_daily_pass', 'super_admin_adjustment')),
  created_at timestamptz not null default now(),
  unique (user_id, course_id, day_number, source)
);

-- =====================================================================
-- 4. Grand Final Assessment (40 Questions = 4 Sections x 10 Questions)
-- =====================================================================
create table if not exists public.grand_test_definitions (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  title text not null,
  description text not null default '',
  total_questions int not null default 40,
  questions_per_section int not null default 10,
  pass_marks int not null default 24,
  time_limit_seconds int not null default 3600,
  sections jsonb not null default '["Basics","Core","Problem Solving","Coding"]'::jsonb,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  updated_at timestamptz not null default now()
);

insert into public.grand_test_definitions (id, course_id, title, description, total_questions, questions_per_section, pass_marks, time_limit_seconds, sections, status)
values (
  'grand-test-100-days-python',
  '100-days-of-python',
  '100 Days of Python — Grand Final Assessment',
  'Comprehensive 40-question final certification assessment across Basics, Core, Problem Solving, and Coding.',
  40,
  10,
  24,
  3600,
  '["Basics","Core","Problem Solving","Coding"]'::jsonb,
  'published'
)
on conflict (id) do nothing;

create table if not exists public.grand_test_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  definition_id text not null references public.grand_test_definitions(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'expired')),
  selected_questions jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  tab_switch_count int not null default 0
);

create index if not exists idx_grand_test_attempts_user
  on public.grand_test_attempts(user_id, status);

create table if not exists public.grand_test_results (
  attempt_id uuid primary key references public.grand_test_attempts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  marks_obtained int not null,
  maximum_marks int not null default 40,
  percentage numeric(5,2) not null,
  passed boolean not null,
  badge_tier text check (badge_tier in ('bronze', 'silver', 'gold', 'platinum')),
  section_scores jsonb not null default '[]'::jsonb,
  total_course_points int not null,
  time_taken_seconds int not null default 0,
  evaluated_at timestamptz not null default now()
);

-- =====================================================================
-- 5. Certificate Templates, Official Issuances, Transcripts & Corrections
-- =====================================================================
create table if not exists public.certificate_templates (
  id text primary key,
  name text not null,
  template_image_url text not null default '/assets/certificates/original-template.jpeg',
  template_width int not null default 1536,
  template_height int not null default 1024,
  overlay_config jsonb not null,
  active_version int not null default 1,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.certificate_templates (id, name, template_image_url, template_width, template_height, overlay_config, active_version, is_active)
values (
  'python-mama-official-v1',
  'Python Mama Official Certificate (Gold & Navy)',
  '/assets/certificates/original-template.jpeg',
  1536,
  1024,
  '{
    "nameBox": { "x": 768, "y": 424, "maxWidth": 820, "baseFontSize": 56, "minFontSize": 26, "color": "#0F1D3A" },
    "pointsValue": { "x": 330, "y": 722, "fontSize": 34, "color": "#0F1D3A", "align": "center" },
    "scoreValue": { "x": 1256, "y": 722, "fontSize": 34, "color": "#0F1D3A", "align": "center" },
    "badgeBox": { "centerX": 768, "centerY": 786, "maxWidth": 266, "maxHeight": 218 },
    "dateValue": { "x": 332, "y": 904, "fontSize": 23, "color": "#0F1D3A", "align": "center" },
    "certIdLabel": { "x": 768, "y": 964, "fontSize": 12, "color": "#334155", "align": "center" },
    "qrBox": { "x": 478, "y": 824, "size": 78 }
  }'::jsonb,
  1,
  true
)
on conflict (id) do nothing;

create table if not exists public.certificate_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id text not null references public.certificate_templates(id) on delete cascade,
  version int not null,
  overlay_config jsonb not null,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_id, version)
);

create table if not exists public.certificate_issuances (
  id uuid primary key default gen_random_uuid(),
  certificate_code text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade default '100-days-of-python',
  grand_test_attempt_id uuid references public.grand_test_attempts(id) on delete set null,
  certificate_name_snapshot text not null,
  badge_tier text not null check (badge_tier in ('bronze', 'silver', 'gold', 'platinum')),
  total_course_points int not null,
  max_course_points int not null default 1000,
  grand_test_score int not null,
  grand_test_max int not null default 40,
  grand_test_percentage numeric(5,2) not null,
  template_id text not null default 'python-mama-official-v1',
  template_version int not null default 1,
  png_storage_path text,
  pdf_storage_path text,
  verification_url text not null,
  status text not null default 'active' check (status in ('active', 'revoked', 'superseded')),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text,
  superseded_by_id uuid references public.certificate_issuances(id) on delete set null
);

create unique index if not exists idx_cert_issuance_one_active_per_course
  on public.certificate_issuances(user_id, course_id)
  where status = 'active';

create table if not exists public.certificate_transcripts (
  id uuid primary key default gen_random_uuid(),
  issuance_id uuid not null unique references public.certificate_issuances(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id text not null default '100-days-of-python',
  daily_scores jsonb not null default '[]'::jsonb,
  section_scores jsonb not null default '[]'::jsonb,
  pdf_storage_path text,
  generated_at timestamptz not null default now()
);

create table if not exists public.certificate_correction_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  issuance_id uuid references public.certificate_issuances(id) on delete set null,
  current_name text not null,
  requested_name text not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- =====================================================================
-- 6. Email Management (Resend Templates, Outbox, Delivery Logs & Webhooks)
-- =====================================================================
create table if not exists public.email_templates (
  id text primary key,
  name text not null,
  subject text not null,
  html_body text not null,
  is_enabled boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.email_templates (id, name, subject, html_body, is_enabled)
values
  ('welcome', 'Welcome to Python Mama', 'Welcome to Python Mama — Confirm Your Certificate Name', '<h1>Welcome {{name}}!</h1><p>Start your 100 Days of Python journey today.</p>', true),
  ('milestone', 'Course Milestone Unlocked', 'You unlocked Milestone {{milestone}} in 100 Days of Python!', '<h1>Great progress, {{name}}!</h1><p>You completed {{days}} official days with {{points}}/1000 points.</p>', true),
  ('grand_test_unlocked', 'Grand Final Assessment Unlocked', 'You unlocked the Python Mama Grand Final Assessment!', '<h1>Ready for the Grand Test, {{name}}!</h1><p>You passed all 100 days with {{points}}/1000 points.</p>', true),
  ('certificate_issued', 'Official Certificate & Transcript Issued', 'Congratulations {{name}} — Your {{tier}} Python Mama Certificate!', '<h1>Congratulations {{name}}!</h1><p>Your {{tier}} certificate ({{certificateCode}}) and transcript are attached.</p>', true),
  ('name_correction', 'Certificate Name Correction Update', 'Update on your Python Mama Certificate Name Request', '<h1>Hello {{name}}</h1><p>Your certificate name request status: {{status}}.</p>', true)
on conflict (id) do nothing;

create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  recipient_email text not null,
  template_id text references public.email_templates(id) on delete set null,
  subject text not null,
  payload jsonb not null default '{}'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'disabled')),
  provider_message_id text,
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists idx_email_outbox_status on public.email_outbox(status, created_at desc);

create table if not exists public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid references public.email_outbox(id) on delete cascade,
  event_type text not null,
  provider_event_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.email_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text unique,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

-- =====================================================================
-- 7. Admin Media Library, Announcements & Scheduled Publications
-- =====================================================================
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  storage_path text not null,
  public_url text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,
  folder text not null default 'general',
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bucket, storage_path)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  cta_label text,
  cta_url text,
  placement text not null default 'homepage' check (placement in ('homepage', 'notes', 'quizzes', 'careers', 'global')),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.publication_schedules (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('note', 'quiz', 'announcement')),
  entity_id text not null,
  publish_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'published', 'cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Extend social popups config table cleanly if needed
insert into public.site_settings (key, value)
values
  ('tagline', '"Learn. Practice. Get Hired."'::jsonb),
  ('cert_tier_thresholds', '{"bronze":[24,27],"silver":[28,31],"gold":[32,35],"platinum":[36,40]}'::jsonb)
on conflict (key) do nothing;

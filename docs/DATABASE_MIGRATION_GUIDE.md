# Database Migration Guide (Python Mama V3)

## Existing V2 Schema (Already Applied)
The Supabase project `https://cbbrtnrckyemllfoucwq.supabase.co` already has:
- `supabase/migrations/001_initial_schema.sql`
- `supabase/policies/rls_policies.sql`
- `supabase/seed.sql`

Do **not** reset, truncate, or drop existing V2 production tables or records.

## Applying V3 Additive Migrations Safely
Run these two files **in order** inside your Supabase Dashboard → **SQL Editor** → **New Query**:

1. **Schema & Role Helper Migration (`002_v3_course_certificates_email.sql`)**
   - Path: [002_v3_course_certificates_email.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/002_v3_course_certificates_email.sql)
   - Creates the isolated `private` schema (not exposed in PostgREST Data API) and the `private.v3_has_any_role(required_roles text[])` helper (`SECURITY DEFINER`, `SET search_path = ''`, checking `public.user_roles` against `auth.uid()`).
   - Adds additive V3 columns on `profiles`, `notes`, and `quiz_definitions`.
   - Creates V3 tables: `courses`, `official_daily_completions`, `course_point_transactions`, `grand_test_definitions`, `grand_test_attempts`, `grand_test_results`, `certificate_templates`, `certificate_template_versions`, `certificate_issuances`, `certificate_transcripts`, `certificate_correction_requests`, `email_templates`, `email_outbox`, `email_delivery_logs`, `email_webhook_events`, `media_assets`, `announcements`, `publication_schedules`.

2. **Hardened V3 Row Level Security Policies (`003_v3_rls_policies.sql`)**
   - Path: [003_v3_rls_policies.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/policies/003_v3_rls_policies.sql)
   - Replaces all `public.has_any_role(...)` calls with `private.v3_has_any_role(...)`.
   - Hardens `public.user_roles` by revoking `INSERT, UPDATE, DELETE` from `anon, authenticated, public` and permitting only own-row/super_admin `SELECT` (preventing privilege escalation).
   - Locks `public.question_answer_keys` and raw `public.grand_test_attempts` from direct student Data API access (`super_admin` / `service_role` only); students interact strictly through sanitized backend endpoints (`/api/grand-test/*`).
   - Enforces ownership and initial `'pending'` / `reviewed_by IS NULL` checks on `public.certificate_correction_requests` inserts and restricts approvals/updates strictly to `super_admin` (`service_role` / `private.v3_has_any_role(array['super_admin'])`).

3. **Super Admin Certificate Override Migration (`004_v3_manual_certificate_override.sql`)**
   - Path: [004_v3_manual_certificate_override.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/004_v3_manual_certificate_override.sql)
   - Adds `issuance_type` (`'course_completion'` | `'admin_special_award'`), `award_title`, `assessment_applicable`, and `reveal_seen_at` to `public.certificate_issuances`.
   - Adds `idempotency_key` unique index on `public.email_outbox` to prevent duplicate email sends.
   - Creates confidential `public.certificate_override_audit` (revoked from `anon`/`authenticated`, `SELECT` strictly `super_admin`-only via `private.v3_has_any_role`) so internal administrative reasons are never leaked publicly or to students.

4. **Email Delivery Observability Migration (`005_v3_email_delivery_observability.sql`)**
   - Path: [005_v3_email_delivery_observability.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/005_v3_email_delivery_observability.sql)
   - Expands `public.email_outbox.status` check constraint to track `'queued'`, `'sent'` (accepted by provider), `'delivered'`, `'bounced'`, `'failed'`, and `'disabled'`.
   - Adds `provider_response`, `delivered_at`, and `bounced_at` columns to `public.email_outbox` plus indexes on `provider_message_id` and `email_delivery_logs(outbox_id, created_at desc)`.

5. **Atomic Certificate Issuance & Reissue RPC (`006_v3_atomic_certificate_reissue.sql`)**
   - Path: [006_v3_atomic_certificate_reissue.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/006_v3_atomic_certificate_reissue.sql)
   - Adds `public.v3_issue_certificate_atomic(...)` PL/pgSQL transaction function (`SECURITY DEFINER`, `SET search_path = ''`) using `pg_advisory_xact_lock` + `FOR UPDATE` row locking to supersede prior active certificates, insert the replacement certificate, link `superseded_by_id` after the replacement row exists, and insert the transcript atomically.
   - Revokes execute from `public, anon, authenticated` and grants strictly to `service_role`.

6. **Additive Performance Indexes (`007_v3_performance_indexes.sql`)**
   - Path: [007_v3_performance_indexes.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/007_v3_performance_indexes.sql)
   - Purely additive `CREATE INDEX IF NOT EXISTS` statements across `quiz_results`, `quiz_attempts`, `quiz_attempt_questions`, `coding_submissions`, `note_progress`, `bookmarks`, `saved_opportunities`, `user_badges`, `profiles`, `certificate_issuances`, `certificate_correction_requests`, and `analytics_events`.
   - Safe on live production data: zero table drops, truncates, or row mutations.
   - **How to apply cleanly in Supabase SQL Editor**:
     1. Ensure migrations `001` through `006` are already applied.
     2. Open **Supabase Dashboard → SQL Editor → New Query**, paste the contents of `supabase/migrations/007_v3_performance_indexes.sql`, and click **Run**.
     3. *(Optional zero-write-lock mode for high-traffic production hours)*: Run each statement individually with `CONCURRENTLY` added after `CREATE INDEX` (e.g., `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_quiz_results_user_created ON public.quiz_results(user_id, created_at DESC);`), one statement at a time, since PostgreSQL forbids `CONCURRENTLY` inside a multi-statement transaction block.
     4. Verify indexes exist by running:
        ```sql
        SELECT indexname, tablename
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname LIKE 'idx_%'
        ORDER BY tablename, indexname;
        ```

7. **CMS Complete Additive Migration (`008_v3_cms_complete.sql`)**
   - Path: [008_v3_cms_complete.sql](file:///Users/kotanaveen/Downloads/Bio%20website/supabase/migrations/008_v3_cms_complete.sql)
   - Expands `public.opportunities` status constraint to support `draft`, `scheduled`, `active`, `closed`, `demo_preview`, `archived` alongside `department`, `locations`, `additional_requirements`, `scheduled_publish_at`, `published_at`, `archived_at`, and `updated_by`.
   - Adds `status` and `archived_at` on `public.companies`.
   - Adds rich CMS columns (`subtitle`, `study_notes`, `coding_examples`, `interview_qa`, `pdf_storage_path`) on `public.notes`, `priority`/`status`/`archived_at`/`updated_at` on `public.announcements`, and `title`/`alt_text`/`updated_at` on `public.media_assets`.
   - Adds two additive indexes ONLY for the new CMS columns (`idx_opportunities_status_schedule`, `idx_announcements_status_placement`), without duplicating or touching any indexes from Migration `007`.
   - Creates backend-only transactional PL/pgSQL RPCs `public.v3_add_note_asset_safe(integer, text, text)` and `public.v3_reorder_note_assets_atomic(integer, uuid[])` restricted exclusively to `service_role` to eliminate handwritten page-number collisions after page deletions.
   - Safe on live production data: zero drops, zero truncates, idempotent when re-run. Open **Supabase Dashboard → SQL Editor → New Query**, paste `supabase/migrations/008_v3_cms_complete.sql`, and click **Run**.
   - *(Safe rollback if needed)*: Existing V3 columns/rows remain intact; only drop the two new RPC functions (`DROP FUNCTION IF EXISTS public.v3_add_note_asset_safe, public.v3_reorder_note_assets_atomic;`) — never drop columns containing live CMS data.

## Data API Exposure Check
In Supabase Dashboard → **Settings** → **API** → **Exposed schemas**:
- Verify that `private` is **not** in the exposed schemas list (default: `public`, `graphql_public`).

## Promoting Your Super Admin Account
After registering your administrator account in Supabase Auth, assign the `super_admin` role in SQL Editor:

```sql
insert into public.user_roles (user_id, role)
values ('YOUR-AUTH-USER-UUID-HERE', 'super_admin')
on conflict (user_id, role) do nothing;
```

**Important**: Never promote roles from frontend code, and never expose `SUPABASE_SERVICE_ROLE_KEY` in `src/` or `admin/`.

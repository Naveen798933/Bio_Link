-- =====================================================================
-- Python Mama V3 — Additive Performance Indexes (Migration 007)
-- Safe, additive-only indexes to prevent full table scans under traffic.
-- Never deletes or modifies existing production data.
-- =====================================================================

-- Student quiz history & verification queries
CREATE INDEX IF NOT EXISTS idx_quiz_results_user_created
  ON public.quiz_results(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_guest_created
  ON public.quiz_attempts(guest_session_id, created_at DESC)
  WHERE guest_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quiz_attempt_questions_attempt
  ON public.quiz_attempt_questions(attempt_id, display_order);

-- Coding submission ownership & lookup
CREATE INDEX IF NOT EXISTS idx_coding_submissions_user_created
  ON public.coding_submissions(user_id, created_at DESC);

-- Notes, bookmarks & saved opportunities batch queries
CREATE INDEX IF NOT EXISTS idx_note_progress_user_completed
  ON public.note_progress(user_id, completed);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user
  ON public.bookmarks(user_id);

CREATE INDEX IF NOT EXISTS idx_saved_opportunities_user
  ON public.saved_opportunities(user_id);

CREATE INDEX IF NOT EXISTS idx_user_badges_user
  ON public.user_badges(user_id);

-- Leaderboard & active student scans
CREATE INDEX IF NOT EXISTS idx_profiles_leaderboard_xp
  ON public.profiles(total_xp DESC)
  WHERE leaderboard_opt_in = TRUE AND account_status = 'active';

-- V3 Official Certificates & Audit history
CREATE INDEX IF NOT EXISTS idx_cert_issuances_user_status
  ON public.certificate_issuances(user_id, status, issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_cert_correction_requests_status
  ON public.certificate_correction_requests(status, created_at DESC);

-- Analytics time-series filtering
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_created
  ON public.analytics_events(event_name, created_at DESC);

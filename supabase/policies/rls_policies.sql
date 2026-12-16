-- Python Mama — Row Level Security Policies (Idempotent)
-- Protected tables (question_answer_keys, hidden question_test_cases,
-- admin_audit_logs, user_roles) have NO public/anonymous access and are
-- accessed exclusively via backend service_role.

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE note_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE note_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_explanations ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempt_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE coding_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_challenge_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE friend_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE revision_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE certificate_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE issued_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_popups ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public Read Policies (Safe non-sensitive catalog content)
DROP POLICY IF EXISTS "Public read enabled navigation" ON navigation_sections;
CREATE POLICY "Public read enabled navigation" ON navigation_sections FOR SELECT USING (enabled = TRUE);

DROP POLICY IF EXISTS "Public read published topics" ON learning_topics;
CREATE POLICY "Public read published topics" ON learning_topics FOR SELECT USING (is_published = TRUE);

DROP POLICY IF EXISTS "Public read published notes" ON notes;
CREATE POLICY "Public read published notes" ON notes FOR SELECT USING (is_public = TRUE AND status IN ('published', 'coming_soon'));

DROP POLICY IF EXISTS "Public read note assets for published notes" ON note_assets;
CREATE POLICY "Public read note assets for published notes" ON note_assets FOR SELECT USING (
  EXISTS (SELECT 1 FROM notes n WHERE n.id = note_assets.note_id AND n.is_public = TRUE AND n.status = 'published')
);

DROP POLICY IF EXISTS "Public read active companies" ON companies;
CREATE POLICY "Public read active companies" ON companies FOR SELECT USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read visible opportunities" ON opportunities;
CREATE POLICY "Public read visible opportunities" ON opportunities FOR SELECT USING (status IN ('active', 'demo_preview', 'closed'));

DROP POLICY IF EXISTS "Public read levels" ON levels;
CREATE POLICY "Public read levels" ON levels FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read badges" ON badges;
CREATE POLICY "Public read badges" ON badges FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read enabled quiz definitions" ON quiz_definitions;
CREATE POLICY "Public read enabled quiz definitions" ON quiz_definitions FOR SELECT USING (is_enabled = TRUE);

DROP POLICY IF EXISTS "Public read certificate definitions" ON certificate_definitions;
CREATE POLICY "Public read certificate definitions" ON certificate_definitions FOR SELECT USING (is_enabled = TRUE);

DROP POLICY IF EXISTS "Public verify certificates by code" ON issued_certificates;
CREATE POLICY "Public verify certificates by code" ON issued_certificates FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read opted-in leaderboard profiles" ON profiles;
CREATE POLICY "Public read opted-in leaderboard profiles" ON profiles FOR SELECT USING (leaderboard_opt_in = TRUE OR auth.uid() = id);

DROP POLICY IF EXISTS "Public read leaderboard entries" ON leaderboard_entries;
CREATE POLICY "Public read leaderboard entries" ON leaderboard_entries FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read sample test cases" ON question_test_cases;
CREATE POLICY "Public read sample test cases" ON question_test_cases FOR SELECT USING (is_hidden = FALSE);

-- Student Self-Owned Policies
DROP POLICY IF EXISTS "Users update own profile" ON profiles;
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users insert own profile" ON profiles;
CREATE POLICY "Users insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users view own roles" ON user_roles;
CREATE POLICY "Users view own roles" ON user_roles FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own note progress" ON note_progress;
CREATE POLICY "Users manage own note progress" ON note_progress FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own bookmarks" ON bookmarks;
CREATE POLICY "Users manage own bookmarks" ON bookmarks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own saved opportunities" ON saved_opportunities;
CREATE POLICY "Users manage own saved opportunities" ON saved_opportunities FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own quiz attempts" ON quiz_attempts;
CREATE POLICY "Users view own quiz attempts" ON quiz_attempts FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own quiz results" ON quiz_results;
CREATE POLICY "Users view own quiz results" ON quiz_results FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own coding submissions" ON coding_submissions;
CREATE POLICY "Users view own coding submissions" ON coding_submissions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own XP ledger" ON xp_transactions;
CREATE POLICY "Users view own XP ledger" ON xp_transactions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own badges" ON user_badges;
CREATE POLICY "Users view own badges" ON user_badges FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own streaks" ON learning_streaks;
CREATE POLICY "Users view own streaks" ON learning_streaks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own activity" ON learning_activity;
CREATE POLICY "Users view own activity" ON learning_activity FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own revision records" ON revision_records;
CREATE POLICY "Users view own revision records" ON revision_records FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own notifications" ON notifications;
CREATE POLICY "Users view own notifications" ON notifications FOR SELECT USING (auth.uid() = user_id);

-- ============================================================================
-- STORAGE BUCKET RLS POLICIES (notes-assets, company-logos, certificates)
-- ============================================================================

DROP POLICY IF EXISTS "Public read notes-assets" ON storage.objects;
CREATE POLICY "Public read notes-assets" ON storage.objects
  FOR SELECT USING (bucket_id = 'notes-assets');

DROP POLICY IF EXISTS "Public read company-logos" ON storage.objects;
CREATE POLICY "Public read company-logos" ON storage.objects
  FOR SELECT USING (bucket_id = 'company-logos');

DROP POLICY IF EXISTS "Admins manage notes-assets and logos" ON storage.objects;
CREATE POLICY "Admins manage notes-assets and logos" ON storage.objects
  FOR ALL USING (
    bucket_id IN ('notes-assets', 'company-logos')
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('content_editor', 'admin', 'super_admin')
    )
  )
  WITH CHECK (
    bucket_id IN ('notes-assets', 'company-logos')
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('content_editor', 'admin', 'super_admin')
    )
  );

-- Private certificates bucket: users only read their own folder (<user_id>/*); uploads handled server-side
DROP POLICY IF EXISTS "Users read own certificates" ON storage.objects;
CREATE POLICY "Users read own certificates" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'certificates'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

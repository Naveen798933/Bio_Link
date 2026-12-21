-- Preserve each policy's command, roles and ownership checks. Evaluate auth.uid() once per query.
SET LOCAL lock_timeout = '5s';
ALTER POLICY "Users manage own bookmarks" ON public."bookmarks" USING (((SELECT auth.uid()) = user_id)) WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "cert_corrections_own_read" ON public."certificate_correction_requests" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "cert_issuances_own_read" ON public."certificate_issuances" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "cert_transcripts_own_read" ON public."certificate_transcripts" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "Users view own coding submissions" ON public."coding_submissions" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "course_points_own_read" ON public."course_point_transactions" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "grand_test_attempts_own_read" ON public."grand_test_attempts" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "grand_test_results_own_read" ON public."grand_test_results" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "Users view own activity" ON public."learning_activity" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own streaks" ON public."learning_streaks" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users manage own note progress" ON public."note_progress" USING (((SELECT auth.uid()) = user_id)) WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own notifications" ON public."notifications" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "official_completions_own_read" ON public."official_daily_completions" USING (((user_id = (SELECT auth.uid())) OR private.v3_has_any_role(ARRAY['super_admin'::text])));
ALTER POLICY "Users view own quiz attempts" ON public."quiz_attempts" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own quiz results" ON public."quiz_results" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own revision records" ON public."revision_records" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users manage own saved opportunities" ON public."saved_opportunities" USING (((SELECT auth.uid()) = user_id)) WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own badges" ON public."user_badges" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own roles" ON public."user_roles" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users view own XP ledger" ON public."xp_transactions" USING (((SELECT auth.uid()) = user_id));

-- Extend the accepted work-mode vocabulary without rewriting any existing listing.
ALTER TABLE public.opportunities DROP CONSTRAINT opportunities_work_mode_check, ADD CONSTRAINT opportunities_work_mode_check CHECK (work_mode IN ('Remote','Hybrid','On-site','Not Disclosed'));

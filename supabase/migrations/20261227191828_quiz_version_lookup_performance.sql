-- Additive quiz lookup indexes; no data or security policy changes.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
CREATE INDEX IF NOT EXISTS idx_question_options_version_sort ON public.question_options(question_version_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_question_test_cases_version ON public.question_test_cases(question_version_id);
ANALYZE public.question_options;
ANALYZE public.question_test_cases;

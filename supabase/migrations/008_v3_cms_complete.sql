-- =====================================================================
-- Python Mama V3 — Complete CMS & Admin Controls (Migration 008)
-- Additive, backward-compatible migration built on top of 001..007.
-- Migration 007 is already applied in production and is NOT repeated here.
-- Safe on live production data: zero drops, zero truncates, zero resets.
--
-- ROLLBACK GUIDANCE (if ever needed):
-- Columns added with ADD COLUMN IF NOT EXISTS can be left inert safely or
-- dropped individually only after rolling back application code.
-- =====================================================================

-- 1. Opportunities: support drafts, scheduled publishing & multi-location rich fields
ALTER TABLE public.opportunities
  DROP CONSTRAINT IF EXISTS opportunities_status_check;

ALTER TABLE public.opportunities
  ADD CONSTRAINT opportunities_status_check
  CHECK (status IN ('draft', 'scheduled', 'active', 'closed', 'demo_preview', 'archived'));

ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS locations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS additional_requirements TEXT,
  ADD COLUMN IF NOT EXISTS scheduled_publish_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2. Companies: lifecycle status without dropping existing active records
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published', 'archived')),
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- 3. Notes CMS: ensure subtitle & structured study materials exist
ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS subtitle TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS study_notes TEXT,
  ADD COLUMN IF NOT EXISTS coding_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS interview_qa JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS pdf_storage_path TEXT;

-- 4. Announcements: support priority, lifecycle status & archive timestamps
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.announcements
SET status = CASE WHEN is_active THEN 'published' ELSE 'draft' END
WHERE status = 'draft' AND is_active = TRUE;

-- 5. Media Assets: editable metadata
ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS alt_text TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 6. Additive indexes for newly introduced CMS status & scheduling columns only
CREATE INDEX IF NOT EXISTS idx_opportunities_status_schedule
  ON public.opportunities(status, scheduled_publish_at, posted_date DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_status_placement
  ON public.announcements(status, placement, priority DESC);

-- 7. Atomic Note Asset Allocation & Reordering RPCs (prevents post-delete collisions)
CREATE OR REPLACE FUNCTION public.v3_add_note_asset_safe(
  p_day INTEGER,
  p_image_url TEXT,
  p_caption TEXT DEFAULT NULL
)
RETURNS public.note_assets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_topic_id TEXT;
  v_note_id UUID;
  v_next_page INTEGER;
  v_inserted public.note_assets;
BEGIN
  v_topic_id := 'day-' || LPAD(p_day::TEXT, GREATEST(2, LENGTH(p_day::TEXT)), '0');
  PERFORM pg_advisory_xact_lock(hashtext('pm_note_asset_' || v_topic_id));

  SELECT id INTO v_note_id
  FROM public.notes
  WHERE topic_id = v_topic_id
  FOR UPDATE;

  IF v_note_id IS NULL THEN
    RAISE EXCEPTION 'Note not found for day %', p_day;
  END IF;

  SELECT COALESCE(MAX(page_number), 0) + 1 INTO v_next_page
  FROM public.note_assets
  WHERE note_id = v_note_id;

  INSERT INTO public.note_assets (note_id, page_number, image_url, caption)
  VALUES (v_note_id, v_next_page, p_image_url, p_caption)
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.v3_reorder_note_assets_atomic(
  p_day INTEGER,
  p_ordered_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_topic_id TEXT;
  v_note_id UUID;
  v_idx INTEGER := 0;
  v_id UUID;
BEGIN
  v_topic_id := 'day-' || LPAD(p_day::TEXT, GREATEST(2, LENGTH(p_day::TEXT)), '0');
  PERFORM pg_advisory_xact_lock(hashtext('pm_note_asset_' || v_topic_id));

  SELECT id INTO v_note_id
  FROM public.notes
  WHERE topic_id = v_topic_id
  FOR UPDATE;

  IF v_note_id IS NULL THEN
    RAISE EXCEPTION 'Note not found for day %', p_day;
  END IF;

  IF p_ordered_ids IS NULL OR
     cardinality(p_ordered_ids) <> (SELECT count(*) FROM public.note_assets WHERE note_id = v_note_id) OR
     cardinality(p_ordered_ids) <> (SELECT count(*) FROM public.note_assets WHERE note_id = v_note_id AND id = ANY(p_ordered_ids))
  THEN
    RAISE EXCEPTION 'Reload the lesson and submit all page IDs exactly once';
  END IF;

  -- Shift existing rows above unique collision space first
  UPDATE public.note_assets
  SET page_number = page_number + 10000
  WHERE note_id = v_note_id;

  FOREACH v_id IN ARRAY p_ordered_ids LOOP
    v_idx := v_idx + 1;
    UPDATE public.note_assets
    SET page_number = v_idx
    WHERE id = v_id AND note_id = v_note_id;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.v3_add_note_asset_safe(INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.v3_add_note_asset_safe(INTEGER, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.v3_reorder_note_assets_atomic(INTEGER, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.v3_reorder_note_assets_atomic(INTEGER, UUID[]) TO service_role;

-- 8. Ensure structured non-secret website settings keys exist cleanly
INSERT INTO public.site_settings (key, value)
VALUES
  (
    'website_cms',
    '{
      "brandName": "Python Mama",
      "tagline": "Learn. Practice. Get Hired.",
      "description": "Interactive Python learning, handwritten notes, randomized quizzes, live coding practice, and tech career opportunities by Python Mama.",
      "logoUrl": "/logo/python-mama-logo.jpg",
      "contactEmail": "naveenkota68@gmail.com",
      "websiteUrl": "https://pythonmama.in",
      "instagramHandle": "@_python_mama",
      "instagramUrl": "https://www.instagram.com/_python_mama/",
      "instagramLatestPostUrl": "https://www.instagram.com/_python_mama/",
      "youtubeHandle": "@python_mamaa",
      "youtubeUrl": "https://youtube.com/@python_mamaa",
      "youtubeLatestVideoUrl": "https://youtube.com/@python_mamaa",
      "showNotesSection": true,
      "showQuizzesSection": true,
      "showCareersSection": true,
      "showFeaturedOpportunities": true,
      "showAnnouncementsBanner": true,
      "maintenanceMode": false,
      "maintenanceMessage": "We are upgrading Python Mama. Please check back in a few minutes.",
      "heroBadgeNotes": "Day 01–100",
      "heroBadgeQuizzes": "Quiz & Code",
      "heroBadgeCareers": "Tech Careers",
      "certificateCourseTitle": "100 Days of Python",
      "certificatePassPercent": 60
    }'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

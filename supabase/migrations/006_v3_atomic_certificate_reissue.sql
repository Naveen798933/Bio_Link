-- Python Mama V3 — Atomic Transactional Certificate Issuance & Reissue RPC
-- Additive migration on top of 001–005.
-- Preserves idx_cert_issuance_one_active_per_course, all foreign keys, and all existing rows.

create or replace function public.v3_issue_certificate_atomic(
  p_id uuid,
  p_certificate_code text,
  p_user_id uuid,
  p_course_id text,
  p_grand_test_attempt_id uuid,
  p_certificate_name_snapshot text,
  p_issuance_type text,
  p_award_title text,
  p_assessment_applicable boolean,
  p_reveal_seen_at timestamptz,
  p_badge_tier text,
  p_total_course_points int,
  p_max_course_points int,
  p_grand_test_score int,
  p_grand_test_max int,
  p_grand_test_percentage numeric,
  p_template_id text,
  p_template_version int,
  p_png_storage_path text,
  p_pdf_storage_path text,
  p_verification_url text,
  p_issued_at timestamptz,
  p_daily_scores jsonb,
  p_section_scores jsonb,
  p_transcript_pdf_storage_path text,
  p_mode text default 'reissue'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev_ids uuid[];
  v_new_cert public.certificate_issuances%rowtype;
  v_new_tx public.certificate_transcripts%rowtype;
begin
  -- Serialize all certificate issuance/reissue operations per (user_id, course_id)
  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id::text || ':' || coalesce(p_course_id, '100-days-of-python'), 0)
  );

  -- Lock currently active rows for this student + course (subquery keeps FOR UPDATE valid in PostgreSQL)
  with locked_rows as (
    select id
    from public.certificate_issuances
    where user_id = p_user_id
      and course_id = p_course_id
      and status = 'active'
    for update
  )
  select coalesce(array_agg(id), '{}'::uuid[])
    into v_prev_ids
  from locked_rows;

  -- In strict 'issue' mode, never supersede silently if an active certificate already exists
  if coalesce(p_mode, 'reissue') = 'issue' and cardinality(v_prev_ids) > 0 then
    raise exception 'ACTIVE_CERTIFICATE_EXISTS: Student already has an active certificate for this course.'
      using errcode = '23505';
  end if;

  -- Step 1: Supersede prior active certificates WITHOUT setting superseded_by_id yet
  -- so the self-referential FK (superseded_by_id -> certificate_issuances.id) is never violated
  -- and idx_cert_issuance_one_active_per_course permits inserting the replacement row.
  if cardinality(v_prev_ids) > 0 then
    update public.certificate_issuances
       set status = 'superseded'
     where id = any(v_prev_ids);
  end if;

  -- Step 2: Insert the replacement active certificate
  insert into public.certificate_issuances (
    id,
    certificate_code,
    user_id,
    course_id,
    grand_test_attempt_id,
    certificate_name_snapshot,
    issuance_type,
    award_title,
    assessment_applicable,
    reveal_seen_at,
    badge_tier,
    total_course_points,
    max_course_points,
    grand_test_score,
    grand_test_max,
    grand_test_percentage,
    template_id,
    template_version,
    png_storage_path,
    pdf_storage_path,
    verification_url,
    status,
    issued_at
  )
  values (
    p_id,
    p_certificate_code,
    p_user_id,
    p_course_id,
    p_grand_test_attempt_id,
    p_certificate_name_snapshot,
    coalesce(p_issuance_type, 'course_completion'),
    coalesce(p_award_title, '100 Days of Python Completion'),
    coalesce(p_assessment_applicable, true),
    p_reveal_seen_at,
    p_badge_tier,
    p_total_course_points,
    p_max_course_points,
    p_grand_test_score,
    p_grand_test_max,
    p_grand_test_percentage,
    p_template_id,
    p_template_version,
    p_png_storage_path,
    p_pdf_storage_path,
    p_verification_url,
    'active',
    coalesce(p_issued_at, now())
  )
  returning * into v_new_cert;

  -- Step 3: Now that p_id exists, link previous superseded rows -> new certificate ID
  if cardinality(v_prev_ids) > 0 then
    update public.certificate_issuances
       set superseded_by_id = v_new_cert.id
     where id = any(v_prev_ids);
  end if;

  -- Step 4: Create the corresponding transcript atomically (any failure rolls back steps 1-3)
  insert into public.certificate_transcripts (
    issuance_id,
    user_id,
    course_id,
    daily_scores,
    section_scores,
    pdf_storage_path
  )
  values (
    v_new_cert.id,
    p_user_id,
    p_course_id,
    coalesce(p_daily_scores, '[]'::jsonb),
    coalesce(p_section_scores, '[]'::jsonb),
    p_transcript_pdf_storage_path
  )
  returning * into v_new_tx;

  return jsonb_build_object(
    'issuance', to_jsonb(v_new_cert),
    'transcript', to_jsonb(v_new_tx),
    'superseded_ids', to_jsonb(v_prev_ids)
  );
end;
$$;

-- Restrict RPC strictly to backend service_role; never expose to anon, authenticated, or public
revoke all on function public.v3_issue_certificate_atomic(
  uuid, text, uuid, text, uuid, text, text, text, boolean, timestamptz,
  text, int, int, int, int, numeric, text, int, text, text, text, timestamptz,
  jsonb, jsonb, text, text
) from public, anon, authenticated;

grant execute on function public.v3_issue_certificate_atomic(
  uuid, text, uuid, text, uuid, text, text, text, boolean, timestamptz,
  text, int, int, int, int, numeric, text, int, text, text, text, timestamptz,
  jsonb, jsonb, text, text
) to service_role;

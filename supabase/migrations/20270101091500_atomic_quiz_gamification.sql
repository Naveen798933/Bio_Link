-- Make non-official quiz gamification replay-safe as one database transaction.
-- A row is claimed per attempt; the row lock serializes concurrent submissions.
begin;

create table if not exists public.quiz_gamification_events (
  attempt_id uuid primary key references public.quiz_attempts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response jsonb,
  created_at timestamptz not null default now()
);

revoke all on table public.quiz_gamification_events from public, anon, authenticated;
grant select, insert, update, delete on table public.quiz_gamification_events to service_role;

create or replace function public.pm_apply_quiz_gamification_once(
  p_user_id uuid,
  p_attempt_id uuid,
  p_result jsonb,
  p_levels jsonb,
  p_correct_answer_xp integer,
  p_topic_completion_xp integer,
  p_daily_completion_xp integer,
  p_mock_completion_xp integer,
  p_perfect_bonus_xp integer,
  p_streak_bonus_xp integer,
  p_timezone text default 'Asia/Kolkata'
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_response jsonb;
  v_category text := coalesce(p_result->>'category', 'topic');
  v_correct integer := coalesce((p_result->>'correctCount')::integer, 0);
  v_total integer := coalesce((p_result->>'totalQuestions')::integer, 0);
  v_percentage numeric := coalesce((p_result->>'percentage')::numeric, 0);
  v_accuracy numeric := coalesce((p_result->>'accuracy')::numeric, 0);
  v_submitted_at timestamptz := coalesce((p_result->>'submittedAt')::timestamptz, now());
  v_today date := (now() at time zone coalesce(nullif(p_timezone, ''), 'Asia/Kolkata'))::date;
  v_total_xp integer;
  v_current_level integer;
  v_next_level integer;
  v_current_streak integer := 0;
  v_longest_streak integer := 0;
  v_last_active date;
  v_next_streak integer := 0;
  v_awarded integer := 0;
  v_new_badges text[] := array[]::text[];
  v_badge text;
  v_activity_type text := 'quiz_' || v_category;
  v_item jsonb;
  v_topic_id text;
  v_concept_id text;
  v_is_correct boolean;
  v_is_attempted boolean;
  v_incorrect_delta integer;
  v_corrected_delta integer;
  v_amount integer;
  v_key text;
  v_type text;
begin
  if p_user_id is null or p_attempt_id is null then
    raise exception 'Quiz gamification requires user and attempt identifiers';
  end if;

  -- The unique insert blocks on a concurrent request for the same attempt.
  insert into public.quiz_gamification_events(attempt_id, user_id)
  values (p_attempt_id, p_user_id)
  on conflict (attempt_id) do nothing;

  select e.response into saved_response
  from public.quiz_gamification_events e
  where e.attempt_id = p_attempt_id and e.user_id = p_user_id
  for update;

  if not found then
    raise exception 'Quiz gamification event ownership mismatch';
  end if;
  if saved_response is not null then
    return saved_response;
  end if;

  select p.total_xp, p.current_level
    into strict v_total_xp, v_current_level
  from public.profiles p
  where p.id = p_user_id
  for update;

  insert into public.learning_streaks(user_id, current_streak, longest_streak)
  values (p_user_id, 0, 0)
  on conflict (user_id) do nothing;

  select s.current_streak, s.longest_streak, s.last_active_date
    into v_current_streak, v_longest_streak, v_last_active
  from public.learning_streaks s
  where s.user_id = p_user_id
  for update;

  -- XP awards are ledger-idempotent and are committed with all other side effects.
  if v_category <> 'retry_mistakes' then
    v_amount := greatest(0, v_correct * greatest(0, p_correct_answer_xp));
    if v_amount > 0 then
      v_key := 'quiz_answers:' || p_attempt_id::text;
      insert into public.xp_transactions(user_id, activity_type, xp_amount, idempotency_key, metadata)
      values (p_user_id, 'quiz_correct_answers', v_amount, v_key, jsonb_build_object('attemptId', p_attempt_id))
      on conflict (idempotency_key) do nothing;
      if found then v_total_xp := v_total_xp + v_amount; v_awarded := v_awarded + v_amount; end if;
    end if;

    v_amount := case
      when v_category = 'daily' then greatest(0, p_daily_completion_xp)
      when v_category like 'mock%' then greatest(0, p_mock_completion_xp)
      else greatest(0, p_topic_completion_xp)
    end;
    if v_amount > 0 then
      v_key := 'quiz_complete:' || p_attempt_id::text;
      v_type := 'quiz_complete_' || v_category;
      insert into public.xp_transactions(user_id, activity_type, xp_amount, idempotency_key, metadata)
      values (p_user_id, v_type, v_amount, v_key, jsonb_build_object('attemptId', p_attempt_id))
      on conflict (idempotency_key) do nothing;
      if found then v_total_xp := v_total_xp + v_amount; v_awarded := v_awarded + v_amount; end if;
    end if;

    if v_total > 0 and v_percentage = 100 and p_perfect_bonus_xp > 0 then
      v_key := 'quiz_perfect:' || p_attempt_id::text;
      insert into public.xp_transactions(user_id, activity_type, xp_amount, idempotency_key, metadata)
      values (p_user_id, 'perfect_score_bonus', p_perfect_bonus_xp, v_key, jsonb_build_object('attemptId', p_attempt_id))
      on conflict (idempotency_key) do nothing;
      if found then v_total_xp := v_total_xp + p_perfect_bonus_xp; v_awarded := v_awarded + p_perfect_bonus_xp; end if;
    end if;
  end if;

  -- One activity/streak update per calendar day, serialized by the streak row lock.
  if v_last_active is distinct from v_today then
    v_next_streak := case when v_last_active = v_today - 1 then v_current_streak + 1 else 1 end;
    v_longest_streak := greatest(v_longest_streak, v_next_streak);
    update public.learning_streaks
      set current_streak = v_next_streak,
          longest_streak = v_longest_streak,
          last_active_date = v_today,
          updated_at = now()
    where user_id = p_user_id;

    insert into public.learning_activity(user_id, activity_date, activity_type)
    values (p_user_id, v_today, v_activity_type);

    if v_next_streak > 0 and mod(v_next_streak, 7) = 0 and p_streak_bonus_xp > 0 then
      v_key := 'streak:' || p_user_id::text || ':' || v_today::text || ':' || v_next_streak::text;
      insert into public.xp_transactions(user_id, activity_type, xp_amount, idempotency_key, metadata)
      values (p_user_id, 'streak_bonus_7d', p_streak_bonus_xp, v_key,
        jsonb_build_object('attemptId', p_attempt_id, 'streak', v_next_streak))
      on conflict (idempotency_key) do nothing;
      if found then v_total_xp := v_total_xp + p_streak_bonus_xp; v_awarded := v_awarded + p_streak_bonus_xp; end if;
    end if;
  else
    v_next_streak := v_current_streak;
  end if;

  -- Apply each review delta once, in this same transaction.
  for v_item in
    select value from jsonb_array_elements(coalesce(p_result->'review', '[]'::jsonb))
  loop
    v_topic_id := nullif(v_item->>'topicId', '');
    v_concept_id := nullif(v_item->>'conceptId', '');
    if v_topic_id is null or v_concept_id is null then continue; end if;

    v_is_correct := coalesce((v_item->>'isCorrect')::boolean, false);
    v_is_attempted := coalesce((v_item->>'isAttempted')::boolean, false);
    v_incorrect_delta := case when v_is_attempted and not v_is_correct then 1 else 0 end;
    v_corrected_delta := case when v_is_correct then 1 else 0 end;

    insert into public.revision_records(
      user_id, topic_id, concept_id, incorrect_count, corrected_count, mastered, last_practiced_at
    )
    values (
      p_user_id, v_topic_id, v_concept_id, v_incorrect_delta, v_corrected_delta,
      (v_corrected_delta >= 2 and v_corrected_delta >= v_incorrect_delta), v_submitted_at
    )
    on conflict (user_id, topic_id, concept_id) do update
    set incorrect_count = public.revision_records.incorrect_count + excluded.incorrect_count,
        corrected_count = public.revision_records.corrected_count + excluded.corrected_count,
        mastered = case
          when v_is_attempted and not v_is_correct then false
          when v_is_correct then
            (public.revision_records.corrected_count + 1 >= 2
             and public.revision_records.corrected_count + 1 >= public.revision_records.incorrect_count)
          else public.revision_records.mastered
        end,
        last_practiced_at = greatest(public.revision_records.last_practiced_at, excluded.last_practiced_at);
  end loop;

  -- Determine badges from the committed post-quiz totals and insert idempotently.
  if v_category <> 'retry_mistakes' and v_total > 0 and v_percentage = 100 then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'perfect_score')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  insert into public.user_badges(user_id, badge_id) values (p_user_id, 'quiz_rookie')
  on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
  if found then v_new_badges := array_append(v_new_badges, v_badge); end if;

  if v_category like 'mock%' then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'mock_test_warrior')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  if v_next_streak >= 7 then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'consistent_learner')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  if v_next_streak >= 30 then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'monthly_champion')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  if v_total_xp >= 6000 then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'python_champion')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  if v_category = 'retry_mistakes' and v_accuracy >= 70 then
    insert into public.user_badges(user_id, badge_id) values (p_user_id, 'comeback_hero')
    on conflict (user_id, badge_id) do nothing returning badge_id into v_badge;
    if found then v_new_badges := array_append(v_new_badges, v_badge); end if;
  end if;

  select (rule->>'level')::integer into strict v_next_level
  from jsonb_array_elements(p_levels) as rules(rule)
  where (rule->>'minXp')::integer <= v_total_xp
  order by (rule->>'minXp')::integer desc
  limit 1;

  update public.profiles
    set total_xp = v_total_xp,
        current_level = v_next_level,
        updated_at = now()
  where id = p_user_id;

  saved_response := jsonb_build_object(
    'xpEarned', v_awarded,
    'newBadges', to_jsonb(v_new_badges),
    'currentLevel', v_next_level,
    'totalXp', v_total_xp,
    'currentStreak', v_next_streak
  );

  update public.quiz_gamification_events
    set response = saved_response
  where attempt_id = p_attempt_id and user_id = p_user_id;

  return saved_response;
end;
$$;

revoke all on function public.pm_apply_quiz_gamification_once(uuid,uuid,jsonb,jsonb,integer,integer,integer,integer,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.pm_apply_quiz_gamification_once(uuid,uuid,jsonb,jsonb,integer,integer,integer,integer,integer,integer,text)
  to service_role;

commit;

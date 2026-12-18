-- Deploy before the backend. One transaction per idempotent XP award.
begin;
create or replace function public.pm_award_xp_once(
  p_user_id uuid, p_activity_type text, p_amount integer,
  p_key text, p_metadata jsonb, p_levels jsonb
) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  new_total integer;
  next_level integer;
begin
  if p_amount = 0 then return 0; end if;
  -- Lock before inserting to serialize different awards for the same profile.
  select greatest(0, total_xp + p_amount) into strict new_total
    from public.profiles where id = p_user_id for update;

  insert into public.xp_transactions(user_id, activity_type, xp_amount, idempotency_key, metadata)
    values (p_user_id, p_activity_type, p_amount, p_key, p_metadata)
    on conflict (idempotency_key) do nothing;
  if not found then return 0; end if;

  select (rule->>'level')::integer into strict next_level
    from jsonb_array_elements(p_levels) as rules(rule)
    where (rule->>'minXp')::integer <= new_total
    order by (rule->>'minXp')::integer desc limit 1;

  update public.profiles
    set total_xp = new_total, current_level = next_level, updated_at = now()
    where id = p_user_id;
  if not found then raise exception 'XP profile update failed'; end if;
  return p_amount;
end;
$$;
revoke all on function public.pm_award_xp_once(uuid,text,integer,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.pm_award_xp_once(uuid,text,integer,text,jsonb,jsonb) to service_role;
commit;

create table public.practice_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day_key date not null,
  counters jsonb not null check (jsonb_typeof(counters)='object' and octet_length(counters::text)<=16384),
  answers jsonb not null check (jsonb_typeof(answers)='object' and octet_length(answers::text)<=2048),
  primary key(owner_id,day_key)
);
alter table public.practice_days enable row level security;
revoke all on public.practice_days from public, anon, authenticated;
grant select,insert,update on public.practice_days to authenticated;
create policy own_practice on public.practice_days for all to authenticated
using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

create function public.sync_practice(p_owner uuid,p_device uuid,p_days jsonb,p_today date)
returns table(day_key date,runs bigint,answers jsonb)
language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is distinct from p_owner or abs(p_today-current_date)>2 then
   raise exception 'Invalid account or day';
 end if;
 insert into public.practice_days as d(owner_id,day_key,counters,answers)
 select p_owner,k::date,jsonb_build_object(p_device::text,greatest(0,(v->>'runs')::int)),v->'answers'
 from jsonb_each(p_days) e(k,v)
 where k::date between p_today-27 and p_today
 order by k
 on conflict on constraint practice_days_pkey do update set
 counters=d.counters || jsonb_build_object(p_device::text,greatest((d.counters->>p_device::text)::int,(excluded.counters->>p_device::text)::int)),
 answers=excluded.answers || d.answers
 where d.counters->>p_device::text is null or (excluded.counters->>p_device::text)::int > (d.counters->>p_device::text)::int or (excluded.answers || d.answers)<>d.answers;
 return query select d.day_key,(select sum(value::int) from jsonb_each_text(d.counters)),d.answers
 from public.practice_days d where d.owner_id=p_owner and d.day_key between p_today-27 and p_today;
end $$;
revoke execute on function public.sync_practice(uuid,uuid,jsonb,date) from public,anon;
grant execute on function public.sync_practice(uuid,uuid,jsonb,date) to authenticated;

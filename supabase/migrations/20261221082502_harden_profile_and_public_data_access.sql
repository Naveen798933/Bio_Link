-- Profile updates and certificate verification are handled by the authorized backend.
revoke insert, update, delete on public.profiles from public, anon, authenticated;
drop policy if exists "Public read opted-in leaderboard profiles" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
revoke select on public.profiles from public, anon;
drop policy if exists "Public verify certificates by code" on public.issued_certificates;
create policy "Users read own legacy certificates" on public.issued_certificates for select to authenticated using ((select auth.uid()) = user_id);
revoke select on public.issued_certificates from public, anon;
-- Correction requests must pass the API's validation, not direct writes.
revoke insert, update, delete on public.certificate_correction_requests from public, anon, authenticated;
drop policy if exists cert_corrections_own_insert on public.certificate_correction_requests;
-- Trigger invocation remains functional; direct execution from the data API is unnecessary.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Do not expose future, draft or expired announcements through the direct data API.
alter policy announcements_public_read on public.announcements using (
  (is_active = true and status = 'published' and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
  or private.v3_has_any_role(array['super_admin'::text])
);

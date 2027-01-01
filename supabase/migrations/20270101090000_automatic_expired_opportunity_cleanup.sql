-- Python Mama: automatically remove expired published career opportunities.
-- Runs daily at 02:00 UTC (07:30 Asia/Kolkata).
-- Saved-opportunity rows are removed by the existing ON DELETE CASCADE FK.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

select cron.schedule(
  'python-mama-expired-opportunities-cleanup',
  '0 2 * * *',
  $job$
    delete from public.opportunities
    where expiry_date is not null
      and expiry_date < current_date
      and status in ('active', 'demo_preview', 'closed', 'archived');
  $job$
);

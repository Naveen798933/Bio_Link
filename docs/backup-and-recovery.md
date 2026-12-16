# Database Backup & Recovery Guide

## 1. Automated Backups (Supabase)
- Enable Point-in-Time Recovery (PITR) or daily automated snapshots in Supabase Dashboard → Database → Backups.
- Retain daily snapshots for at least 7–30 days depending on plan tier.

## 2. Manual Logical Export
```bash
pg_dump "$SUPABASE_DB_URL" --schema=public --format=custom --file=python_mama_backup_$(date +%Y%m%d).dump
```

## 3. Restore Procedure
1. Create a staging database or fresh Supabase branch before restoring into production.
2. Restore schema & data:
```bash
pg_restore --clean --if-exists --no-owner --dbname="$TARGET_DB_URL" python_mama_backup_YYYYMMDD.dump
```
3. Re-verify `supabase/policies/rls_policies.sql` is active before switching `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.

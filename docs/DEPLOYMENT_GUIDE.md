# Python Mama V3 — Production Deployment Guide

## Architecture Summary
1. **Student Web (`src/`)** -> Deploy root workspace on Vercel (`http://localhost:5173` locally).
2. **Independent Super Admin (`admin/`)** -> Deploy `admin/` directory as a **separate** Vercel project (`http://localhost:5174` locally).
3. **Backend API (`server/`)** -> Deploy `server/` on Render or Node hosting (`http://localhost:4000` locally).
4. **Supabase (`https://cbbrtnrckyemllfoucwq.supabase.co`)** -> PostgreSQL, Auth, and Storage (`notes-assets`, `company-logos`, private `certificates`).
5. **Resend** -> Transactional emails (`EMAIL_ENABLED=false` safely queues records until `RESEND_API_KEY` + verified domain are configured).

## Step 1 — Run V3 Database Migrations
Execute in Supabase SQL Editor in order:
1. `supabase/migrations/002_v3_course_certificates_email.sql`
2. `supabase/policies/003_v3_rls_policies.sql`

Promote your admin user in SQL Editor:
```sql
insert into public.user_roles (user_id, role)
values ('YOUR_AUTH_UUID', 'super_admin')
on conflict (user_id, role) do nothing;
```

## Step 2 — Configure Environment Variables
- **Student Vercel Project**:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_API_BASE_URL` = Backend Render URL
- **Admin Vercel Project** (`Root Directory: admin`):
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_API_BASE_URL` = Backend Render URL
- **Backend Server (Render)**:
  - `NODE_ENV=production`
  - `PORT=4000`
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `FRONTEND_ORIGIN` = Student production URL
  - `ADMIN_ORIGIN` = Admin production URL
  - `FRONTEND_URL` = Student production URL
  - `PLATFORM_TIMEZONE=Asia/Kolkata`
  - `EMAIL_ENABLED=true` (when ready)
  - `RESEND_API_KEY` (when using Resend)
  - `RESEND_WEBHOOK_SECRET` (from Resend webhook settings)
  - `EMAIL_FROM=Python Mama <no-reply@yourdomain.com>`
  - `EMAIL_REPLY_TO=support@yourdomain.com`

## Step 3 — Supabase Auth Redirect URLs
In Supabase Dashboard → Authentication → URL Configuration:
- Add both Student URL (`https://your-student-site.vercel.app/**`) and Admin URL (`https://your-admin-site.vercel.app/**`) to Redirect URLs.

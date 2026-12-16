# Python Mama V3 — Master Implementation Plan

**Project**: Python Mama V3 (Student Web + Independent Super Admin + Express Backend + Supabase + Resend)  
**Supabase URL**: `https://cbbrtnrckyemllfoucwq.supabase.co`  
**Certificate Template Dimensions**: `1536 × 1024` (`assets/certificates/original-template.jpeg`)  
**Badges**: `bronze.jpeg` (`1312×1199`), `silver.jpeg` (`1312×1199`), `gold.jpeg` (`1312×1199`), `platinum.jpeg` (`1402×1122`)

---

## Architecture Overview

1. **Application A — Student Website (`src/`, `http://localhost:5173`)**
   - Preserves Python Mama logo (`public/logo/python-mama-logo.jpg`), 5-scene entrance animation, floating Python mascot (15 states), floating social dock, 3 cylindrical primary navigation cards (`Python Notes`, `Python Quizzes`, `Jobs & Internships`), and all existing V2 notes, quizzes, coding sandbox, careers, saved items, and analytics.
   - Adds confirmed `certificate_name` during registration & Google onboarding, name correction workflow, sequential 100-day roadmap (`Days 01–07` live, `Day 08` Coming Soon, `Day 09+` unpublished), Official Daily 10-question / 10-point Quiz Engine (pass `>= 6/10` permanently locks score; fail retries without locking/accumulating points) separated from Practice Mode & XP, Grand Final Assessment (`4 sections × 10 Qs = 40 Qs`, pass `>= 24/40`, Bronze `24–27` / Silver `28–31` / Gold `32–35` / Platinum `36–40`), Certificate Wallet, Complete 100-Day Transcript PDF, Public QR Verification (`/certificate/verify/:certificateId`), and 6-scene Cinematic Certificate Reveal.
   - Embedded `/admin` entrypoint is removed from the student site and isolated in Application B.

2. **Application B — Independent Super Admin Panel (`admin/`, `http://localhost:5174`)**
   - Separate Vite + React + TypeScript + Tailwind application deployable as its own Vercel project with `<meta name="robots" content="noindex, nofollow" />`.
   - `super_admin`-only Supabase login + server-verified `user_roles` check.
   - Modules: Overview, Students, Courses, Handwritten Notes Manager (multi-image upload, drag-reorder, Reel/YouTube/Short links), Media Library, Companies, Jobs & Internships, Question Bank (filters, CSV/JSON bulk import), Assessment Config (Official Daily & Grand Test), Certificate Studio (interactive overlay preview + auto-fit calibration + 4 badge preview), Issued Certificates (issue, revoke, reissue), Transcripts, Name Correction Requests, Email Management (templates, outbox retry, delivery logs), Social Links, Announcements, Analytics, Settings, Audit Logs, CSV Export (formula-injection hardened).

3. **Application C — Backend API (`server/`, `http://localhost:4000`)**
   - Strict CORS for `FRONTEND_ORIGIN` (`http://localhost:5173`) and `ADMIN_ORIGIN` (`http://localhost:5174`).
   - All `/api/admin/*` routes strictly require `super_admin` (`requireRoles('super_admin')`).
   - Official daily quiz scoring, Grand Final Assessment engine, transactional database locking (`official_daily_completions`), transparent badge PNG pipeline, exact coordinate PNG + PDF certificate generator, 100-day transcript PDF generator, verification endpoint, and Resend transactional email outbox + Svix/Resend webhook signature verification (`EMAIL_ENABLED` flag).

---

## Phased Execution Schedule

| Phase | Scope | Status |
|---|---|---|
| Phase 01 | Audit V2 repo, configure workspace scripts & V3 docs | In Progress |
| Phase 02 | Additive SQL migrations (`002_v3_course_certificates_email.sql`, `003_v3_rls_policies.sql`) & migration guide | Pending |
| Phase 03 | Certificate & badge edge-connected transparent PNG pipeline | Pending |
| Phase 04 | Backend V3 repositories, strict CORS/RBAC, Admin/Media/Course/Cert/Email APIs | Pending |
| Phase 05 | Independent Super Admin application (`admin/` on port 5174) | Pending |
| Phase 06 | Student registration `certificate_name`, Google confirmation & correction workflow | Pending |
| Phase 07 | Student Official Daily 10-pt Quiz Engine, 100-Day Roadmap & Grand Final Test (40 Qs) | Pending |
| Phase 08 | Server PNG/PDF Certificate Generator, Transcript PDF, Verification & Resend Outbox | Pending |
| Phase 09 | Cinematic Achievement Reveal, Certificate Wallet, Mascot 15 states & Leaderboards | Pending |
| Phase 10 | Visual preview validation (4 badges + long/Unicode names), Vitest suite, builds & docs | Pending |

# Python Mama — Full-Stack 3D Education, Coding Practice & Career Platform

**Learn. Practice. Get Hired.**

Built for Python Mama Instagram (`@_python_mama`) and YouTube (`@python_mamaa`) bio traffic.

---

## Architecture Overview

- **Frontend (`src/`)**: React 19 + Vite + TypeScript + Tailwind CSS v4 + GSAP + ScrollTrigger + Framer Motion + Three.js (`@react-three/fiber` + `@react-three/drei`) + CodeMirror 6 + Pyodide Web Worker (`src/workers/pyodide.worker.ts`) + Recharts + TanStack Query + Zustand + jsPDF + QRCode.
- **Backend API (`server/`)**: Node.js + Express + TypeScript + Zod + Helmet + Rate Limiting + Supabase JWT/RBAC auth + Fisher–Yates Randomization Engine + Parameterized Question Generator + Isolated Python Sandbox Adapter + Idempotent XP/Streak/Badge/Certificate Engine.
- **Database (`supabase/`)**: Normalized PostgreSQL schema (`supabase/migrations/001_initial_schema.sql`), Row Level Security (`supabase/policies/rls_policies.sql`), and seed rules (`supabase/seed.sql`).
- **Docs (`docs/`)**: OpenAPI spec (`docs/openapi.yaml`) and Database Backup & Recovery guide (`docs/backup-and-recovery.md`).

---

## Local Setup & Commands

### 1. Frontend (Vercel target)
```bash
npm install
cp .env.example .env
npm run dev
```

### 2. Backend API (Render target)
```bash
npm --prefix server install
cp server/.env.example server/.env
npm --prefix server run dev
```

### 3. Typecheck, Lint, Tests & Production Build
```bash
# Frontend
npm run typecheck
npm run lint
npm run test
npm run build

# Backend API
npm --prefix server run typecheck
npm --prefix server run test
npm --prefix server run build
```

---

## Deployment Instructions

### Supabase (Database, Auth & Storage)
1. Create a Supabase project and run `supabase/migrations/001_initial_schema.sql`, `supabase/policies/rls_policies.sql`, and `supabase/seed.sql`.
2. In Supabase Auth → Providers, enable Email/Password and Google OAuth (configure Site URL & Redirect URLs).
3. Create Storage buckets `notes-assets`, `company-logos`, and `certificates` as needed.

### Render (Backend API)
1. Deploy `server/` using `render.yaml` (`buildCommand: npm install && npm run build`, `startCommand: npm run start`).
2. Configure `FRONTEND_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `PYTHON_SANDBOX_URL` (isolated Piston/Judge0-compatible Python runner for official coding grading).

### Vercel (Frontend)
1. Deploy the repository root using `vercel.json` (Vite preset + SPA rewrites).
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL` (your Render URL), and `VITE_ANALYTICS_PROVIDER=vercel`.

---

## Daily Content Updates
- **Official Logo**: Stored at `public/logo/python-mama-logo.jpg`.
- **Day 01–08 Curriculum**: Configured in `src/data/notes.json`. Add handwritten page image paths under `handwrittenPages` (or upload via `/admin`) and flip Day 08 status from `"coming_soon"` to `"published"` when ready. Days 09+ remain internal (`isPublic: false`) until approved.
- **Jobs & Internships**: Managed in `src/data/companies.json` and `src/data/jobs.json` (or via `/admin`).

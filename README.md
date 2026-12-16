# Python Mama — Interactive Education & Career Platform

**Code. Learn. Grow.**

A mobile-first, 3D interactive web application built for **Python Mama** Instagram (`@_python_mama`) and YouTube (`@python_mamaa`) bio traffic.

## Tech Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**
- **GSAP** (Cinematic 5-scene entrance, staggered card reveals, radial social dock, popups)
- **Three.js + React Three Fiber + Drei** (Lazy-loaded ambient orbital geometry & particles with automatic WebGL/low-power fallback & inactive-tab pause)
- **React Router v7** (Code-split routes with SPA rewrite support)
- **Lucide React**
- **Optional Supabase** (`src/services/supabaseClient.ts`) & **Vercel Analytics** (`@vercel/analytics`)

---

## Brand Logo Setup

Your official Python Mama logo is configured at:

```text
public/logo/python-mama-logo.jpg
```

If you ever replace it with `.png`, `.svg`, or `.webp`, update `logo.src` in `src/data/siteConfig.ts`.

---

## Local Development

```bash
npm install
npm run dev
```

## Typechecking, Linting & Production Build

```bash
npm run typecheck
npm run lint
npm run build
npm run preview
```

---

## Content Management Guide

All public content is managed via typed JSON & TypeScript data files in `src/data/`:

### 1. Adding or Updating Python Notes (`src/data/notes.json`)

- Place PDF files inside `public/notes/` (for example, `public/notes/day-01.pdf`).
- Update the matching day entry in `src/data/notes.json`:
  - Set `"status": "published"`
  - Set `"pdfUrl": "/notes/day-01.pdf"`
  - Set `"videoUrl": "https://youtube.com/..."` (optional)
- To add Day 18+, append a new object following the `NoteItem` interface (`id`, `day`, `title`, `description`, `summary`, `keyTakeaways`, `pdfUrl`, `videoUrl`, `publishedDate`, `status`, `tags`).

### 2. Adding Companies (`src/data/companies.json`)

- Place company logos inside `public/companies/` and set `"logo": "/companies/company-name.png"` (leave `null` for clean initials fallback).
- Add a company object with `id`, `slug`, `name`, `industry`, `shortDescription`, `fullDescription`, `website`, `careersUrl`, and `isActive: true`.

### 3. Adding Jobs & Internships (`src/data/jobs.json`)

- Add an entry referencing `"companyId"` from `companies.json`.
- Set `"status": "active"`, provide a genuine `"applyUrl"`, `"postedDate"`, `"expiryDate"` (`YYYY-MM-DD`), and leave unavailable fields as `null` (displayed cleanly as `Not Disclosed`).
- Expired opportunities (`expiryDate` in the past or `"status": "closed"`) are automatically excluded from active listings.

### 4. Enabling Future Homepage Sections (`src/data/navigation.ts`)

- Open `src/data/navigation.ts` and flip `"enabled": true` on any configured future card (e.g., Java Notes, Interview Preparation, Daily Quizzes) or append a new item.

---

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in Vercel (`Framework Preset: Vite`).
3. `vercel.json` is already configured with SPA route rewrites (`/ -> /index.html`), security headers, and static asset caching.
4. Optionally add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_ANALYTICS_PROVIDER` in Vercel Environment Variables.

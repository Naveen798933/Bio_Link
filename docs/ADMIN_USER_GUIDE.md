# Python Mama V3 — Super Admin User Guide

## 1. Launching the Independent Super Admin Panel
- **Development**: Run `npm run dev:all` (or `npm run dev:admin`) and open `http://localhost:5174`.
- **Security Rules**:
  - The Super Admin panel is completely isolated from the public student website (`/admin` has been removed from `src/`).
  - It includes `<meta name="robots" content="noindex, nofollow, noarchive" />` and `admin/public/robots.txt`.
  - Every API request to `/api/admin/*` validates both your Supabase JWT and the server-side `user_roles` table for `super_admin`.

## 2. Managing 100-Day Notes & Lesson Video Links
1. Open the **100-Day Notes** tab and choose any day (`Day 01` through `Day 100`).
2. Update Title, Description, Learning Objectives, Lesson Explanation, Publication Status (`published`, `coming_soon`, or `draft`), and scheduled publish date.
3. Paste day-specific **Instagram Reel**, **Instagram Post**, **YouTube Short**, **YouTube Video**, and optional PDF attachment URLs — these appear automatically under **"Having Doubts?"** on that lesson page.
4. Click **Upload Pages** to push handwritten note pages directly to Supabase Storage (`notes-assets`), reorder pages cleanly with Up/Down arrows, or delete obsolete pages.

## 3. Question Bank & JSON Bulk Import
- Open **Question Bank** to inspect active questions across Days `01–100`.
- Paste up to 200 validated JSON question objects and click **Import JSON Batch**.

## 4. Certificate Studio & Correction Requests
- **Certificate Studio**: Calibrate exact overlay pixel coordinates (`1536×1024`), switch badge tiers (`bronze`, `silver`, `gold`, `platinum`) or enter long/Unicode test names, click **Render Live Preview** to inspect actual server-generated output, and click **Save Version**.
- **Issued Certificates**: Export `certificates.csv` (formula-injection protected), revoke invalid credentials with an audit reason, or reissue updated certificates (automatically superseding the older version).
- **Name Corrections**: Review student correction requests and click **Approve & Reissue** to atomically update the student's confirmed name and issue a corrected certificate + transcript.

## 5. Resend Email Management
- Edit branded transactional templates (`welcome`, `milestone`, `grand_test_unlocked`, `certificate_issued`, `name_correction`).
- Send test emails, inspect delivery statuses in **Outbox & Delivery Queue**, and retry failed deliveries.

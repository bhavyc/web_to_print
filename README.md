# Digital Heroes Press — Custom Web-to-Print Platform (PRD Level 2)

A transactional, multi-division web-to-print platform built for **Digital Heroes** with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS**, **Supabase (Postgres + Auth + Private Storage)**, and a **Server-Side Print-File & Variable-Data CSV Engine**.

---

## Core Capabilities Implemented

- **Six Print Divisions Under One Roof (§01, §04)**  
  `Labels & Stickers`, `Race & Event Numbers`, `MTB Boards`, `Stamps`, `Trophies`, and `Laser-Cut Work` — backed by a parameter-driven catalogue (`divisions`, `products`, `templates`) with zero SKU bloat.
- **Live Instant-Price Calculator (§05)**  
  Dynamic `widthMm × heightMm` area pricing, orientation swap, material multipliers, finishing surcharges, automatic volume discount tiers, and VAT-inclusive totals (20% UK VAT).
- **Constrained Web-to-Print Designer (§06)**  
  Interactive drag-and-drop layers strictly clamped inside `safe_margin_mm`, toggleable bleed (`+3mm`) and crop-mark guides, custom logo upload, template switching, and finished artwork upload path (`PDF`, `SVG`, `AI`, `PNG`).
- **Server-Side Print-File & CSV Variable-Data Engine (§07)**  
  - Powered by `@resvg/resvg-js` (300 DPI PNGs with bundled TTF fonts), `pdf-lib` (exact mm `TrimBox` + `BleedBox` + vector crop marks), `papaparse`, and `jszip`.
  - Per-placeholder fitting rules (`shrinkToFit`, horizontal tracking tightening, min/max font size, 2-line wrap) shared deterministically between browser preview and server RIP.
  - CSV merge outputs one PDF + one PNG per row plus a combined multi-page press PDF and `manifest.json` packaged into `OrderID_ProductType_Date_Output.zip`.
- **Versioned Proof & Approval Gate (§08)**  
  Proofs stored as `v1`, `v2`, … with full `proof_approval_logs`. Print-ready files remain strictly locked (`409 Conflict`) until a proof revision is approved, and are strictly isolated from customer accounts (`403 Forbidden` + RLS).
- **Customer Dashboard & One-Click Reorder (§09, §10)**  
  Account & profile settings, order history with 6-stage pipeline tracker, saved designs with print-readiness score, active proof review/change requests, one-click reorder, and downloadable VAT Invoice PDFs.
- **Internal Production Console (§11)**  
  Searchable job database across `QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED`, ready-for-production lock indicators, ZIP/individual RIP downloads, Xero Invoice JSON export, pipeline advancement, archive, analytics, product spec editor, and user role management.

---

## Local Setup & New Supabase / Vercel Deployment (§15)

### 1. Create a NEW Supabase Project
1. Create a brand-new project in [Supabase](https://supabase.com/dashboard).
2. Open **SQL Editor** and run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. Run [`supabase/seed.sql`](./supabase/seed.sql) (or click either Demo button on `/login`, which auto-seeds the catalog and creates verified demo accounts).

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your new Supabase keys:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
Optional integrations:
- `STRIPE_SECRET_KEY` + `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (when omitted, the built-in PCI Sandbox Card 4242 test checkout is used).
- `RESEND_API_KEY` + `EMAIL_FROM` (when omitted, all emails are logged cleanly in `email_notifications` and viewable in Admin Analytics).

### 3. Run Locally & Verify Tests
```bash
npm install
npx vitest run
npm run build
npm run dev
```

### 4. Deploy to a NEW Vercel Account
1. Push this repository to GitHub (`.env.local` is gitignored).
2. Sign in to a **new** Vercel account, import the repository, and add the exact environment variables above in **Project Settings → Environment Variables** (update `NEXT_PUBLIC_APP_URL` to your `https://your-app.vercel.app` URL).
3. Deploy — `next.config.ts` already configures `serverExternalPackages: ['@resvg/resvg-js']` for serverless compatibility.

---

## Evaluation Test Credentials (§15)

On `/login`, you can click **"Demo Customer"** or **"Demo Admin"** to auto-provision and sign in immediately, or use:
- **Customer Account**: `customer@digitalheroes.co.in` / `DemoCustomer2026!`
- **Admin Account**: `admin@digitalheroes.co.in` / `DemoAdmin2026!`

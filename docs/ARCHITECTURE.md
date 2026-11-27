# Architecture & Resolved PRD Ambiguities

Per PRD §FIN (*"Where it is silent, make a reasonable decision, document it, and be ready to defend it"*), below are the architectural decisions made and how each ambiguity was resolved.

## 1. Ambiguity Resolutions

| Area | Ambiguity in Brief | Decision & Rationale |
|---|---|---|
| **Currency & VAT Rate** | Brief requires VAT-inclusive totals and Xero-ready export without fixing currency or rate. | Standardized on **GBP (`£`)** with a product-level `vat_rate` column defaulting to **20% (`0.2000`)** and Xero `TaxType: OUTPUT2`. Changing currency/rate is a single database parameter update. |
| **Parametric Pricing Formula** | Brief mandates dynamic sizing without one SKU per dimension. | Implemented area-based formula: `unitCost = max(min_unit_price, (widthMm * heightMm / 100) * rate_per_sq_cm * material.multiplier)`, plus `finish.extra_per_unit`, volume tier `%` discount on the run cost, and amortized `base_setup_fee + finish.setup_extra`. |
| **Print-Area Clamping vs Rejection** | Brief states *"unprintable artwork cannot be created."* | Enforced **proactive clamping** (`clampElementToSafeZone`) during drag/resize/edit in the browser AND validated again on save/order, guaranteeing zero out-of-bounds submissions while keeping UX fluid. |
| **Placeholder Fitting Determinism** | Browser previews and server CSV outputs could diverge if rendered differently. | Both the browser studio and the Node.js print engine share the exact same pure functions: `fitTextToBox()` (`src/lib/designer/constraints.ts`) and `buildDesignSvg()` (`src/lib/designer/svg-builder.ts`) using physical PDF points (`1 mm = 2.83464567 pt`) and bundled TTF fonts (`SpaceGrotesk`, `Inter`, `JetBrainsMono`). |
| **Payment Gateway Evaluation** | Evaluators may test without entering live Stripe API keys. | Integrated real **Stripe Checkout Sessions** (`stripe` SDK) when `STRIPE_SECRET_KEY` is present, alongside a built-in **PCI Sandbox Card (4242)** checkout path so evaluators can test full order capture, proof generation, and Xero export immediately. |
| **Email Notifications Without SMTP** | Evaluators testing fresh deployments may not configure an SMTP/Resend key. | Integrated **Resend** HTTP API when `RESEND_API_KEY` is configured, and persisted every email event (`order_confirmed`, `proof_ready`, `proof_approved`, `changes_requested`, `status_updated`, `order_completed`) in `email_notifications` for inspection in Admin Analytics. |
| **Proof Approval → RIP Trigger** | Brief states print files unlock upon proof approval. | Approving a proof (`PATCH /api/orders/[id]/proofs`) immediately runs `generateProductionPackage()` server-side, stores files in the private `production-files` bucket, unlocks Admin download routes, and advances order status to `PRODUCTION`. |

## 2. Security & Role Isolation

- **Middleware / Next.js 16 Proxy (`src/proxy.ts`)**: Refreshes Supabase JWT cookies and enforces role redirects on `/dashboard` and `/admin`.
- **Database RLS (`001_initial_schema.sql`)**:
  - `production_files` table and `production-files` storage bucket deny all customer access (`is_admin()` only).
  - `prevent_role_escalation` Postgres trigger blocks non-admin role updates on `profiles`.
- **API Gate (`/api/admin/orders/[id]/production-files`)**: Double-checks `actor.role === 'admin'` (`403`) AND `approvedProof` presence (`409`) before streaming any RIP file.

## 3. Scalability Paths (§14)

- **New Divisions**: Inserting rows in `divisions` and `products` surfaces new ranges across the homepage hub, instant calculator, studio, and admin filters with zero code edits.
- **Corporate Multi-Account Ordering**: `organizations` table and `organization_id` foreign keys on `profiles` and `orders` are already provisioned in the schema.
- **Mobile App Readiness**: Clean JSON REST APIs (`/api/catalog`, `/api/pricing/calculate`, `/api/designs`, `/api/orders`) use Zod validation and standard Bearer/Cookie auth.
- **Xero API Sync**: Every order persists a complete `xero_payload` matching Xero's `ACCREC` Invoice schema, ready to POST to `https://api.xero.com/api.xro/2.0/Invoices`.

# Database Schema & Architecture Documentation

This document details the Supabase PostgreSQL schema defined in [`supabase/migrations/001_initial_schema.sql`](../supabase/migrations/001_initial_schema.sql) and seeded via [`supabase/seed.sql`](../supabase/seed.sql).

## Design Principles

1. **Zero SKU Bloat (Parameter-Driven Catalogue)**:
   - Instead of storing hundreds of size-specific SKUs, `products` stores parametric bounds (`min_width_mm`, `max_width_mm`, `min_height_mm`, `max_height_mm`, `bleed_mm`, `safe_margin_mm`, `dpi`), pricing formulas (`base_setup_fee`, `rate_per_sq_cm`, `min_unit_price`), and JSONB arrays for `materials`, `finishes`, and `volume_tiers`.
   - Adding a 7th print division only requires inserting a row in `divisions` and `products` — zero code changes.

2. **Strict Role Separation (RLS + API Enforcement)**:
   - `profiles.role` (`customer` | `admin`) is protected by a `BEFORE UPDATE` trigger (`prevent_role_escalation`) so customers cannot elevate their own privileges.
   - `production_files` and the `production-files` storage bucket have **zero customer SELECT access** via RLS and server-side route guards.
   - Print-ready files are additionally gated by the **Proof Approval Gate**: files are only generated/unlocked once the active `proofs` row has `status = 'approved'`.

3. **Versioned Proofs & Auditability**:
   - `proofs` stores immutable snapshots (`v1`, `v2`, ...) with `preview_svg` and `snapshot_json`.
   - `proof_approval_logs` records every `submitted`, `approved`, and `changes_requested` action with `actor_id`, `actor_email`, `actor_role`, `comment`, and timestamp.

4. **Scalability & Accounting Readiness**:
   - `organizations` table supports corporate / multi-account ordering (`organization_id` FK on `profiles` and `orders`).
   - `orders.xero_payload` stores a Xero-ready invoice payload (`Type: ACCREC`, `Contact`, `LineItems`, `AccountCode`, `TaxType`, `CurrencyCode`).
   - `email_notifications` logs all lifecycle notifications alongside optional Resend delivery.

## Entity Relationship Overview

- `organizations` 1──* `profiles`
- `divisions` 1──* `products` 1──* `templates`
- `divisions` 1──* `gallery_items`
- `profiles` 1──* `saved_designs`
- `profiles` 1──* `orders`
- `orders` 1──* `proofs` 1──* `proof_approval_logs`
- `orders` 1──* `production_files` (Admin-only, unlocked post-approval)
- `orders` 1──* `order_status_history`
- `orders` 1──* `email_notifications`

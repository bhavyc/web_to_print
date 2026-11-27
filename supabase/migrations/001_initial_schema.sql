-- ============================================================================
-- Digital Heroes Web-to-Print Platform (Level 2 PRD)
-- Initial Database Schema, RLS Policies, Triggers & Storage Setup
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ----------------------------------------------------------------------------
-- 1. Organizations (Scalability §14: corporate / multi-account ordering ready)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  billing_email TEXT,
  vat_number TEXT,
  xero_contact_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Profiles (Extends auth.users with role separation: customer | admin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  company_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  billing_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper function to check admin role safely inside RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Trigger: auto-create profile when a new Supabase auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevent non-admin users from self-escalating role
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
    -- Allow service_role (auth.uid() IS NULL) to update role
    IF auth.uid() IS NOT NULL THEN
      RAISE EXCEPTION 'Only administrators may change user roles';
    END IF;
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role ON public.profiles;
CREATE TRIGGER protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();

-- ----------------------------------------------------------------------------
-- 3. Print Divisions & Parameter-Driven Products (§04, §14)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#2D6A4F',
  badge_code TEXT NOT NULL DEFAULT 'DIV',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES public.divisions(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  summary TEXT NOT NULL,
  base_setup_fee NUMERIC(10, 2) NOT NULL DEFAULT 8.00,
  rate_per_sq_cm NUMERIC(10, 5) NOT NULL DEFAULT 0.01500,
  min_unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0.25,
  min_width_mm INT NOT NULL DEFAULT 25,
  max_width_mm INT NOT NULL DEFAULT 600,
  min_height_mm INT NOT NULL DEFAULT 25,
  max_height_mm INT NOT NULL DEFAULT 600,
  default_width_mm INT NOT NULL DEFAULT 150,
  default_height_mm INT NOT NULL DEFAULT 100,
  bleed_mm NUMERIC(5, 2) NOT NULL DEFAULT 3.0,
  safe_margin_mm NUMERIC(5, 2) NOT NULL DEFAULT 5.0,
  dpi INT NOT NULL DEFAULT 300,
  supported_orientations TEXT[] NOT NULL DEFAULT ARRAY['landscape', 'portrait'],
  materials JSONB NOT NULL DEFAULT '[]'::jsonb,
  finishes JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity_presets INT[] NOT NULL DEFAULT ARRAY[25, 50, 100, 250, 500],
  volume_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  supports_csv_merge BOOLEAN NOT NULL DEFAULT FALSE,
  vat_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.2000,
  xero_account_code TEXT NOT NULL DEFAULT '200',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Standard',
  background_color TEXT NOT NULL DEFAULT '#FAF8F5',
  accent_color TEXT NOT NULL DEFAULT '#2D6A4F',
  schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES public.divisions(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  client_label TEXT NOT NULL,
  specs_summary TEXT NOT NULL,
  material_name TEXT NOT NULL,
  dimensions_mm TEXT NOT NULL,
  preview_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  featured BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Saved Designs (§06, §09, §10)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_designs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  template_id UUID REFERENCES public.templates(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  design_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  artwork_mode TEXT NOT NULL DEFAULT 'designer' CHECK (artwork_mode IN ('designer', 'upload')),
  uploaded_file_path TEXT,
  uploaded_file_name TEXT,
  print_readiness_score INT NOT NULL DEFAULT 100 CHECK (print_readiness_score BETWEEN 0 AND 100),
  preview_svg TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. Orders, Pipeline, Proofs, Approval Logs, Print Files & Email Logs
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE DEFAULT ('DH-2026-' || LPAD(nextval('public.order_number_seq')::TEXT, 4, '0')),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  saved_design_id UUID REFERENCES public.saved_designs(id) ON DELETE SET NULL,
  division_slug TEXT NOT NULL,
  product_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ORDER' CHECK (status IN ('QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED')),
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  design_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  artwork_mode TEXT NOT NULL DEFAULT 'designer' CHECK (artwork_mode IN ('designer', 'upload')),
  uploaded_file_path TEXT,
  uploaded_file_name TEXT,
  csv_data JSONB,
  row_count INT NOT NULL DEFAULT 1,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price_ex_vat NUMERIC(10, 4) NOT NULL,
  discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  subtotal_ex_vat NUMERIC(10, 2) NOT NULL,
  vat_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.2000,
  vat_amount NUMERIC(10, 2) NOT NULL,
  total_inc_vat NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'GBP',
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  payment_provider TEXT NOT NULL DEFAULT 'demo_card',
  payment_reference TEXT,
  shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  xero_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  customer_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  version_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'changes_requested', 'superseded')),
  preview_svg TEXT,
  preview_storage_path TEXT,
  snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.proof_approval_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  proof_id UUID NOT NULL REFERENCES public.proofs(id) ON DELETE CASCADE,
  version_label TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('submitted', 'approved', 'changes_requested')),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.production_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  proof_id UUID NOT NULL REFERENCES public.proofs(id) ON DELETE RESTRICT,
  output_folder TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'png', 'zip', 'manifest')),
  row_index INT,
  storage_path TEXT NOT NULL,
  file_size_bytes INT NOT NULL DEFAULT 0,
  dpi INT NOT NULL DEFAULT 300,
  bleed_mm NUMERIC(5, 2) NOT NULL DEFAULT 3.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_by_email TEXT,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_preview TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'logged_local' CHECK (delivery_status IN ('sent', 'logged_local', 'failed')),
  provider_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookups & filtering
CREATE INDEX IF NOT EXISTS idx_products_division ON public.products(division_id);
CREATE INDEX IF NOT EXISTS idx_saved_designs_user ON public.saved_designs(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_division ON public.orders(division_slug);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proofs_order ON public.proofs(order_id);
CREATE INDEX IF NOT EXISTS idx_production_files_order ON public.production_files(order_id);

-- ----------------------------------------------------------------------------
-- 6. Enable Row Level Security (Strict Role Separation §03, §10)
-- ----------------------------------------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proof_approval_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

-- Public catalogue read access
CREATE POLICY "Public can view active divisions" ON public.divisions FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admins manage divisions" ON public.divisions FOR ALL USING (public.is_admin());

CREATE POLICY "Public can view active products" ON public.products FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admins manage products" ON public.products FOR ALL USING (public.is_admin());

CREATE POLICY "Public can view active templates" ON public.templates FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admins manage templates" ON public.templates FOR ALL USING (public.is_admin());

CREATE POLICY "Public can view gallery" ON public.gallery_items FOR SELECT USING (TRUE);
CREATE POLICY "Admins manage gallery" ON public.gallery_items FOR ALL USING (public.is_admin());

-- Organizations
CREATE POLICY "Admins manage organizations" ON public.organizations FOR ALL USING (public.is_admin());
CREATE POLICY "Members view own organization" ON public.organizations FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.organization_id = organizations.id)
);

-- Profiles
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_admin());

-- Saved designs
CREATE POLICY "Customers manage own saved designs" ON public.saved_designs FOR ALL USING (auth.uid() = user_id OR public.is_admin());

-- Orders
CREATE POLICY "Customers view own orders" ON public.orders FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Customers create own orders" ON public.orders FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins manage all orders" ON public.orders FOR UPDATE USING (public.is_admin());

-- Proofs & Logs
CREATE POLICY "Users view proofs for own orders" ON public.proofs FOR SELECT USING (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = proofs.order_id AND o.user_id = auth.uid())
);
CREATE POLICY "Users and admins insert proofs" ON public.proofs FOR INSERT WITH CHECK (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = proofs.order_id AND o.user_id = auth.uid())
);
CREATE POLICY "Users update proof review on own orders" ON public.proofs FOR UPDATE USING (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = proofs.order_id AND o.user_id = auth.uid())
);

CREATE POLICY "Users view approval logs for own orders" ON public.proof_approval_logs FOR SELECT USING (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = proof_approval_logs.order_id AND o.user_id = auth.uid())
);
CREATE POLICY "Users insert approval logs for own orders" ON public.proof_approval_logs FOR INSERT WITH CHECK (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = proof_approval_logs.order_id AND o.user_id = auth.uid())
);

-- Order Status History
CREATE POLICY "Users view status history for own orders" ON public.order_status_history FOR SELECT USING (
  public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_status_history.order_id AND o.user_id = auth.uid())
);
CREATE POLICY "Admins insert status history" ON public.order_status_history FOR INSERT WITH CHECK (public.is_admin());

-- Production Files: STRICTLY ADMIN ONLY (Customers NEVER see production files §10)
CREATE POLICY "Admins only access production files" ON public.production_files FOR ALL USING (public.is_admin());

-- Email Notifications: Admins see all; customers see emails sent to them
CREATE POLICY "Users view own email logs" ON public.email_notifications FOR SELECT USING (
  public.is_admin() OR EXISTS (
    SELECT 1 FROM public.orders o WHERE o.id = email_notifications.order_id AND o.user_id = auth.uid()
  )
);

-- ----------------------------------------------------------------------------
-- 7. Storage Buckets (Private production files + customer uploads)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('customer-uploads', 'customer-uploads', FALSE),
  ('production-files', 'production-files', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Customers manage own uploads" ON storage.objects
  FOR ALL USING (
    bucket_id = 'customer-uploads' AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'customer-uploads' AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
  );

CREATE POLICY "Admins only access production bucket" ON storage.objects
  FOR ALL USING (bucket_id = 'production-files' AND public.is_admin())
  WITH CHECK (bucket_id = 'production-files' AND public.is_admin());

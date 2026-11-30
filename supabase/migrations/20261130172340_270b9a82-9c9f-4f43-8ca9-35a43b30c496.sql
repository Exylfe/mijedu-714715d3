-- ===== Enums =====
CREATE TYPE public.business_status AS ENUM ('pending_verification','verified','partnership_pending','active_partner','suspended','rejected');
CREATE TYPE public.campaign_status AS ENUM ('draft','submitted','under_review','quotation_pending','awaiting_payment','approved','scheduled','active','paused','completed','rejected','cancelled');
CREATE TYPE public.event_status AS ENUM ('submitted','under_review','quotation_pending','awaiting_payment','approved','scheduled','completed','rejected','cancelled');
CREATE TYPE public.invoice_status AS ENUM ('issued','partially_paid','paid','void','overdue');
CREATE TYPE public.partnership_status AS ENUM ('applied','approved','active','expired','rejected','cancelled');
CREATE TYPE public.contract_status AS ENUM ('draft','sent','signed','active','expired','terminated');

-- ===== Brands extension (existing rows become 'verified', new rows default pending) =====
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS industry text;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS business_status public.business_status NOT NULL DEFAULT 'verified';
ALTER TABLE public.brands ALTER COLUMN business_status SET DEFAULT 'pending_verification';
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS status_reason text;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS verified_at timestamptz;
CREATE INDEX IF NOT EXISTS brands_business_status_idx ON public.brands (business_status);
CREATE INDEX IF NOT EXISTS brands_user_id_idx ON public.brands (user_id);

-- ===== Helpers =====
CREATE OR REPLACE FUNCTION public.is_brand_member(_brand_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.brands b WHERE b.id = _brand_id AND b.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.entity_members m WHERE m.entity_type = 'brand' AND m.entity_id = _brand_id AND m.user_id = auth.uid()))
$$;
CREATE OR REPLACE FUNCTION public.is_brand_manager(_brand_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.brands b WHERE b.id = _brand_id AND b.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.entity_members m WHERE m.entity_type = 'brand' AND m.entity_id = _brand_id
               AND m.user_id = auth.uid() AND m.team_role IN ('owner','admin','editor')))
$$;
CREATE OR REPLACE FUNCTION public.brand_is_commercial(_brand_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.brands WHERE id = _brand_id AND business_status IN ('verified','partnership_pending','active_partner'))
$$;
CREATE OR REPLACE FUNCTION public.log_admin_action(_action text, _details jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.admin_action_logs (admin_id, action, details) VALUES (auth.uid(), _action, _details)
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- Only super admins can change brand verification/commercial status
CREATE OR REPLACE FUNCTION public.guard_brand_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin(auth.uid()) THEN
    IF auth.uid() IS NOT NULL AND TG_OP = 'UPDATE' AND NEW.business_status IS DISTINCT FROM OLD.business_status THEN
      PERFORM public.log_admin_action('business_status_change', jsonb_build_object('brand_id', NEW.id, 'from', OLD.business_status, 'to', NEW.business_status, 'reason', NEW.status_reason));
      IF NEW.business_status = 'verified' AND OLD.verified_at IS NULL THEN NEW.verified_at := now(); END IF;
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.business_status := 'pending_verification'; NEW.verified_at := NULL; NEW.status_reason := NULL;
  ELSE
    NEW.business_status := OLD.business_status; NEW.verified_at := OLD.verified_at; NEW.status_reason := OLD.status_reason;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_brand_status BEFORE INSERT OR UPDATE ON public.brands
FOR EACH ROW EXECUTE FUNCTION public.guard_brand_status();

-- ===== Private business details =====
CREATE TABLE public.brand_business_details (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  legal_name text, contact_name text, business_email text, phone text, address text,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb, registration_number text,
  submitted_for_review_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.brand_business_details TO authenticated;
GRANT ALL ON public.brand_business_details TO service_role;
ALTER TABLE public.brand_business_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY bbd_select ON public.brand_business_details FOR SELECT TO authenticated
  USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY bbd_insert ON public.brand_business_details FOR INSERT TO authenticated
  WITH CHECK (public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY bbd_update ON public.brand_business_details FOR UPDATE TO authenticated
  USING (public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_bbd_touch BEFORE UPDATE ON public.brand_business_details FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Partnership plans =====
CREATE TABLE public.partnership_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, tier text NOT NULL DEFAULT 'standard', description text,
  joining_fee numeric(14,2) NOT NULL DEFAULT 0 CHECK (joining_fee >= 0),
  recurring_fee numeric(14,2) NOT NULL DEFAULT 0 CHECK (recurring_fee >= 0),
  billing_period text NOT NULL DEFAULT 'monthly', duration_months integer NOT NULL DEFAULT 12 CHECK (duration_months > 0),
  currency text NOT NULL DEFAULT 'MWK',
  advertising_privileges text, discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  sponsorship_opportunities text, campaign_benefits text, renewal_conditions text,
  is_active boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partnership_plans TO authenticated;
GRANT ALL ON public.partnership_plans TO service_role;
ALTER TABLE public.partnership_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY plans_select ON public.partnership_plans FOR SELECT TO authenticated USING (is_active OR public.is_super_admin(auth.uid()));
CREATE POLICY plans_admin_insert ON public.partnership_plans FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY plans_admin_update ON public.partnership_plans FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY plans_admin_delete ON public.partnership_plans FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_plans_touch BEFORE UPDATE ON public.partnership_plans FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Partnerships =====
CREATE TABLE public.partnerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.partnership_plans(id),
  status public.partnership_status NOT NULL DEFAULT 'applied',
  applicant_notes text, admin_notes text,
  starts_at date, ends_at date, decided_by uuid, decided_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partnerships_brand_status_idx ON public.partnerships (brand_id, status);
CREATE INDEX partnerships_plan_idx ON public.partnerships (plan_id);
GRANT SELECT, INSERT, UPDATE ON public.partnerships TO authenticated;
GRANT ALL ON public.partnerships TO service_role;
ALTER TABLE public.partnerships ENABLE ROW LEVEL SECURITY;
CREATE POLICY partnerships_select ON public.partnerships FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY partnerships_insert ON public.partnerships FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_brand_manager(brand_id) AND public.brand_is_commercial(brand_id) AND status = 'applied'));
CREATE POLICY partnerships_update ON public.partnerships FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id))
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id));
CREATE TRIGGER trg_partnerships_touch BEFORE UPDATE ON public.partnerships FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Ad products =====
CREATE TABLE public.ad_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, product_type text NOT NULL, category text, description text,
  pricing_mode text NOT NULL DEFAULT 'quote' CHECK (pricing_mode IN ('fixed','quote')),
  price numeric(14,2) CHECK (price IS NULL OR price >= 0), currency text NOT NULL DEFAULT 'MWK',
  duration_days integer, eligibility text, partner_only boolean NOT NULL DEFAULT false,
  capacity integer CHECK (capacity IS NULL OR capacity >= 0), is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ad_products TO authenticated;
GRANT ALL ON public.ad_products TO service_role;
ALTER TABLE public.ad_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY ad_products_select ON public.ad_products FOR SELECT TO authenticated USING (is_active OR public.is_super_admin(auth.uid()));
CREATE POLICY ad_products_admin_insert ON public.ad_products FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY ad_products_admin_update ON public.ad_products FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY ad_products_admin_delete ON public.ad_products FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_ad_products_touch BEFORE UPDATE ON public.ad_products FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Contracts =====
CREATE TABLE public.contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  contract_type text NOT NULL CHECK (contract_type IN ('partnership','advertising','sponsorship','event_sponsorship')),
  title text NOT NULL, status public.contract_status NOT NULL DEFAULT 'draft',
  starts_at date, ends_at date,
  document_path text, signed_document_path text,
  business_signatory_name text, business_signatory_title text, mijedu_signatory_name text,
  notes text, created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contracts_brand_status_idx ON public.contracts (brand_id, status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contracts TO authenticated;
GRANT ALL ON public.contracts TO service_role;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY contracts_select ON public.contracts FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY contracts_admin_insert ON public.contracts FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY contracts_update ON public.contracts FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id))
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id));
CREATE POLICY contracts_admin_delete ON public.contracts FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_contracts_touch BEFORE UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Exclusivity =====
CREATE TABLE public.exclusivity_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  category text NOT NULL, scope_tribe_id uuid REFERENCES public.tribes(id),
  starts_at date NOT NULL, ends_at date NOT NULL CHECK (ends_at >= starts_at),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','ended','revoked')),
  contract_id uuid REFERENCES public.contracts(id), approved_by uuid, approved_at timestamptz, notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX excl_category_period_idx ON public.exclusivity_agreements (category, status, starts_at, ends_at);
CREATE INDEX excl_brand_idx ON public.exclusivity_agreements (brand_id);
CREATE INDEX excl_tribe_idx ON public.exclusivity_agreements (scope_tribe_id);
CREATE INDEX excl_contract_idx ON public.exclusivity_agreements (contract_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exclusivity_agreements TO authenticated;
GRANT ALL ON public.exclusivity_agreements TO service_role;
ALTER TABLE public.exclusivity_agreements ENABLE ROW LEVEL SECURITY;
CREATE POLICY excl_select ON public.exclusivity_agreements FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY excl_admin_insert ON public.exclusivity_agreements FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY excl_admin_update ON public.exclusivity_agreements FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY excl_admin_delete ON public.exclusivity_agreements FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));

-- Approving exclusivity requires a linked contract
CREATE OR REPLACE FUNCTION public.guard_exclusivity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'approved' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    IF NEW.contract_id IS NULL THEN RAISE EXCEPTION 'Exclusivity must be documented by a contract before approval'; END IF;
    IF EXISTS (SELECT 1 FROM public.exclusivity_agreements e WHERE e.id <> NEW.id AND e.status = 'approved'
      AND e.category = NEW.category AND e.brand_id <> NEW.brand_id
      AND (e.scope_tribe_id IS NULL OR NEW.scope_tribe_id IS NULL OR e.scope_tribe_id = NEW.scope_tribe_id)
      AND daterange(e.starts_at, e.ends_at, '[]') && daterange(NEW.starts_at, NEW.ends_at, '[]')) THEN
      RAISE EXCEPTION 'Another brand already holds approved exclusivity for this category and period';
    END IF;
    NEW.approved_by := auth.uid(); NEW.approved_at := now();
    PERFORM public.log_admin_action('exclusivity_approved', jsonb_build_object('id', NEW.id, 'brand_id', NEW.brand_id, 'category', NEW.category));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_exclusivity BEFORE INSERT OR UPDATE ON public.exclusivity_agreements FOR EACH ROW EXECUTE FUNCTION public.guard_exclusivity();

-- ===== Campaigns =====
CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  ad_product_id uuid REFERENCES public.ad_products(id),
  name text NOT NULL, objectives text, promoted_item text, description text,
  target_audience text, target_tribe_ids uuid[] NOT NULL DEFAULT '{}',
  start_date date, end_date date, budget numeric(14,2) CHECK (budget IS NULL OR budget >= 0),
  currency text NOT NULL DEFAULT 'MWK', formats text[] NOT NULL DEFAULT '{}', desired_outcomes text,
  status public.campaign_status NOT NULL DEFAULT 'draft',
  admin_notes text, approved_by uuid, approved_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX campaigns_brand_status_idx ON public.campaigns (brand_id, status);
CREATE INDEX campaigns_status_period_idx ON public.campaigns (status, start_date, end_date);
CREATE INDEX campaigns_product_idx ON public.campaigns (ad_product_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;
GRANT ALL ON public.campaigns TO service_role;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaigns_select ON public.campaigns FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY campaigns_insert ON public.campaigns FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_brand_manager(brand_id) AND public.brand_is_commercial(brand_id)));
CREATE POLICY campaigns_update ON public.campaigns FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id))
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id));
CREATE POLICY campaigns_delete ON public.campaigns FOR DELETE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR (public.is_brand_manager(brand_id) AND status = 'draft'));
CREATE TRIGGER trg_campaigns_touch BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.guard_campaign()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.ad_products%ROWTYPE; _old public.campaign_status;
BEGIN
  _old := CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END;
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin(auth.uid()) THEN
    -- Businesses: only draft/submitted/cancelled transitions, and only editable while draft
    IF TG_OP = 'INSERT' THEN
      IF NEW.status NOT IN ('draft','submitted') THEN NEW.status := 'draft'; END IF;
      NEW.admin_notes := NULL; NEW.approved_by := NULL; NEW.approved_at := NULL;
    ELSE
      NEW.admin_notes := OLD.admin_notes; NEW.approved_by := OLD.approved_by; NEW.approved_at := OLD.approved_at;
      NEW.brand_id := OLD.brand_id;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT ((OLD.status = 'draft' AND NEW.status IN ('submitted','cancelled'))
             OR (OLD.status IN ('submitted','under_review','quotation_pending','awaiting_payment') AND NEW.status = 'cancelled')) THEN
          RAISE EXCEPTION 'You cannot move this campaign to %', NEW.status;
        END IF;
      ELSIF OLD.status <> 'draft' THEN
        RAISE EXCEPTION 'Only draft campaigns can be edited';
      END IF;
    END IF;
    IF NEW.ad_product_id IS NOT NULL THEN
      SELECT * INTO _p FROM public.ad_products WHERE id = NEW.ad_product_id;
      IF _p.partner_only AND NOT EXISTS (SELECT 1 FROM public.brands WHERE id = NEW.brand_id AND business_status = 'active_partner') THEN
        RAISE EXCEPTION 'This advertising product is available to active partners only';
      END IF;
    END IF;
  ELSIF auth.uid() IS NOT NULL AND NEW.status IS DISTINCT FROM _old THEN
    -- Admin approval checks: exclusivity held by another brand blocks approval
    IF NEW.status IN ('approved','scheduled','active') AND NEW.ad_product_id IS NOT NULL THEN
      SELECT * INTO _p FROM public.ad_products WHERE id = NEW.ad_product_id;
      IF _p.category IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.exclusivity_agreements e WHERE e.status = 'approved' AND e.category = _p.category
          AND e.brand_id <> NEW.brand_id
          AND (e.scope_tribe_id IS NULL OR cardinality(NEW.target_tribe_ids) = 0 OR e.scope_tribe_id = ANY(NEW.target_tribe_ids))
          AND daterange(e.starts_at, e.ends_at, '[]') && daterange(COALESCE(NEW.start_date, current_date), COALESCE(NEW.end_date, NEW.start_date, current_date), '[]')) THEN
        RAISE EXCEPTION 'Another brand holds approved exclusivity for this category during these dates';
      END IF;
      IF _p.capacity IS NOT NULL AND (SELECT count(*) FROM public.campaigns c WHERE c.ad_product_id = _p.id AND c.id <> NEW.id
          AND c.status IN ('approved','scheduled','active')
          AND daterange(COALESCE(c.start_date, current_date), COALESCE(c.end_date, c.start_date, current_date), '[]')
           && daterange(COALESCE(NEW.start_date, current_date), COALESCE(NEW.end_date, NEW.start_date, current_date), '[]')) >= _p.capacity THEN
        RAISE EXCEPTION 'No inventory left for this product during these dates';
      END IF;
    END IF;
    IF NEW.status = 'approved' THEN NEW.approved_by := auth.uid(); NEW.approved_at := now(); END IF;
    PERFORM public.log_admin_action('campaign_status_change', jsonb_build_object('campaign_id', NEW.id, 'from', _old, 'to', NEW.status));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_campaign BEFORE INSERT OR UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.guard_campaign();

CREATE TABLE public.campaign_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  file_path text NOT NULL, file_name text NOT NULL, uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaign_materials_campaign_idx ON public.campaign_materials (campaign_id);
CREATE INDEX campaign_materials_brand_idx ON public.campaign_materials (brand_id);
GRANT SELECT, INSERT, DELETE ON public.campaign_materials TO authenticated;
GRANT ALL ON public.campaign_materials TO service_role;
ALTER TABLE public.campaign_materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY cm_select ON public.campaign_materials FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY cm_insert ON public.campaign_materials FOR INSERT TO authenticated
  WITH CHECK ((public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND c.brand_id = campaign_materials.brand_id));
CREATE POLICY cm_delete ON public.campaign_materials FOR DELETE TO authenticated USING (public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()));

-- ===== Campus events =====
CREATE TABLE public.campus_event_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  event_type text NOT NULL, title text NOT NULL, tribe_id uuid REFERENCES public.tribes(id),
  preferred_dates text, estimated_attendance integer CHECK (estimated_attendance IS NULL OR estimated_attendance >= 0),
  sponsorship_requirements text, branding_requirements text,
  budget numeric(14,2) CHECK (budget IS NULL OR budget >= 0), currency text NOT NULL DEFAULT 'MWK', notes text,
  status public.event_status NOT NULL DEFAULT 'submitted', admin_notes text, scheduled_date date,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_brand_status_idx ON public.campus_event_requests (brand_id, status);
CREATE INDEX events_tribe_idx ON public.campus_event_requests (tribe_id);
GRANT SELECT, INSERT, UPDATE ON public.campus_event_requests TO authenticated;
GRANT ALL ON public.campus_event_requests TO service_role;
ALTER TABLE public.campus_event_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY events_select ON public.campus_event_requests FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY events_insert ON public.campus_event_requests FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_brand_manager(brand_id) AND public.brand_is_commercial(brand_id)));
CREATE POLICY events_update ON public.campus_event_requests FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id))
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_brand_manager(brand_id));
CREATE TRIGGER trg_events_touch BEFORE UPDATE ON public.campus_event_requests FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.guard_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF public.is_super_admin(auth.uid()) THEN
    IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
      PERFORM public.log_admin_action('event_status_change', jsonb_build_object('event_id', NEW.id, 'from', OLD.status, 'to', NEW.status));
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'submitted'; NEW.admin_notes := NULL; NEW.scheduled_date := NULL;
  ELSE
    NEW.admin_notes := OLD.admin_notes; NEW.scheduled_date := OLD.scheduled_date; NEW.brand_id := OLD.brand_id;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (NEW.status = 'cancelled' AND OLD.status IN ('submitted','under_review','quotation_pending','awaiting_payment')) THEN
      RAISE EXCEPTION 'You cannot move this event to %', NEW.status;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_event BEFORE INSERT OR UPDATE ON public.campus_event_requests FOR EACH ROW EXECUTE FUNCTION public.guard_event();

-- ===== Quotations =====
CREATE TABLE public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  event_id uuid REFERENCES public.campus_event_requests(id) ON DELETE SET NULL,
  title text NOT NULL, line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total numeric(14,2) NOT NULL CHECK (total >= 0), currency text NOT NULL DEFAULT 'MWK',
  valid_until date, notes text,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','accepted','declined','expired','withdrawn')),
  issued_by uuid DEFAULT auth.uid(), responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quotations_brand_status_idx ON public.quotations (brand_id, status);
CREATE INDEX quotations_campaign_idx ON public.quotations (campaign_id);
CREATE INDEX quotations_event_idx ON public.quotations (event_id);
GRANT SELECT, INSERT, UPDATE ON public.quotations TO authenticated;
GRANT ALL ON public.quotations TO service_role;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
CREATE POLICY quotes_select ON public.quotations FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY quotes_admin_insert ON public.quotations FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY quotes_admin_update ON public.quotations FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- ===== Invoices & payments =====
CREATE SEQUENCE public.invoice_number_seq START 1001;
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  invoice_number text NOT NULL UNIQUE DEFAULT ('MIJ-' || to_char(now(), 'YYYY') || '-' || nextval('public.invoice_number_seq')::text),
  source_type text NOT NULL CHECK (source_type IN ('partnership','quotation','manual')),
  source_id uuid, description text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0), currency text NOT NULL DEFAULT 'MWK',
  due_date date, status public.invoice_status NOT NULL DEFAULT 'issued', issued_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoices_brand_status_idx ON public.invoices (brand_id, status);
CREATE INDEX invoices_source_idx ON public.invoices (source_type, source_id);
GRANT USAGE ON SEQUENCE public.invoice_number_seq TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY invoices_select ON public.invoices FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY invoices_admin_insert ON public.invoices FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY invoices_admin_update ON public.invoices FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_invoices_touch BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0), currency text NOT NULL DEFAULT 'MWK',
  method text NOT NULL CHECK (method IN ('bank_transfer','mobile_money','cash','cheque','other')),
  reference text, paid_on date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected')),
  notes text, recorded_by uuid NOT NULL DEFAULT auth.uid(), confirmed_by uuid, confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_invoice_idx ON public.payments (invoice_id);
CREATE INDEX payments_brand_status_idx ON public.payments (brand_id, status);
GRANT SELECT, INSERT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY payments_select ON public.payments FOR SELECT TO authenticated USING (public.is_brand_member(brand_id) OR public.is_super_admin(auth.uid()));
CREATE POLICY payments_insert ON public.payments FOR INSERT TO authenticated
  WITH CHECK (status = 'pending' AND (public.is_brand_manager(brand_id) OR public.is_super_admin(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND i.brand_id = payments.brand_id));

-- ===== Ad events (written only via record_ad_event) =====
CREATE TABLE public.ad_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  placement text NOT NULL, event_type text NOT NULL CHECK (event_type IN ('impression','view','click')),
  user_id uuid NOT NULL, viewer_tribe_id uuid, day date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, placement, event_type, user_id, day)
);
CREATE INDEX ad_events_campaign_created_idx ON public.ad_events (campaign_id, created_at);
GRANT SELECT ON public.ad_events TO authenticated;
GRANT ALL ON public.ad_events TO service_role;
ALTER TABLE public.ad_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY ad_events_admin_select ON public.ad_events FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));

-- ===== Revenue sharing (prepared, disabled) =====
CREATE TABLE public.revenue_share_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  operating_cost_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (operating_cost_pct BETWEEN 0 AND 100),
  student_pool_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (student_pool_pct BETWEEN 0 AND 100),
  eligibility_rules text, is_enabled boolean NOT NULL DEFAULT false, effective_from date,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (operating_cost_pct + student_pool_pct <= 100)
);
GRANT SELECT, INSERT, UPDATE ON public.revenue_share_policies TO authenticated;
GRANT ALL ON public.revenue_share_policies TO service_role;
ALTER TABLE public.revenue_share_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY rsp_admin_select ON public.revenue_share_policies FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE POLICY rsp_admin_insert ON public.revenue_share_policies FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY rsp_admin_update ON public.revenue_share_policies FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_rsp_touch BEFORE UPDATE ON public.revenue_share_policies FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.campaign_reward_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  policy_id uuid NOT NULL REFERENCES public.revenue_share_policies(id),
  gross_revenue numeric(14,2) NOT NULL CHECK (gross_revenue >= 0),
  operating_cost numeric(14,2) NOT NULL, student_pool numeric(14,2) NOT NULL, mijedu_revenue numeric(14,2) NOT NULL,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cra_campaign_idx ON public.campaign_reward_allocations (campaign_id);
CREATE INDEX cra_policy_idx ON public.campaign_reward_allocations (policy_id);
GRANT SELECT ON public.campaign_reward_allocations TO authenticated;
GRANT ALL ON public.campaign_reward_allocations TO service_role;
ALTER TABLE public.campaign_reward_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY cra_admin_select ON public.campaign_reward_allocations FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));

CREATE TABLE public.creator_earnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  allocation_id uuid REFERENCES public.campaign_reward_allocations(id) ON DELETE SET NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0), currency text NOT NULL DEFAULT 'MWK',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid','void')),
  reason text, flagged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ce_user_status_idx ON public.creator_earnings (user_id, status);
CREATE INDEX ce_campaign_idx ON public.creator_earnings (campaign_id);
CREATE INDEX ce_allocation_idx ON public.creator_earnings (allocation_id);
GRANT SELECT, UPDATE ON public.creator_earnings TO authenticated;
GRANT ALL ON public.creator_earnings TO service_role;
ALTER TABLE public.creator_earnings ENABLE ROW LEVEL SECURITY;
CREATE POLICY ce_select ON public.creator_earnings FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin(auth.uid()));
CREATE POLICY ce_admin_update ON public.creator_earnings FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_ce_touch BEFORE UPDATE ON public.creator_earnings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.earnings_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  earning_id uuid NOT NULL REFERENCES public.creator_earnings(id) ON DELETE CASCADE,
  old_amount numeric(14,2), new_amount numeric(14,2), old_status text, new_status text,
  reason text, adjusted_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ea_earning_idx ON public.earnings_adjustments (earning_id);
GRANT SELECT ON public.earnings_adjustments TO authenticated;
GRANT ALL ON public.earnings_adjustments TO service_role;
ALTER TABLE public.earnings_adjustments ENABLE ROW LEVEL SECURITY;
CREATE POLICY ea_admin_select ON public.earnings_adjustments FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.audit_earnings_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.amount IS DISTINCT FROM OLD.amount OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.earnings_adjustments (earning_id, old_amount, new_amount, old_status, new_status, reason, adjusted_by)
    VALUES (NEW.id, OLD.amount, NEW.amount, OLD.status, NEW.status, NEW.reason, auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_audit_earnings AFTER UPDATE ON public.creator_earnings FOR EACH ROW EXECUTE FUNCTION public.audit_earnings_change();

-- ===== Workflow RPCs =====
-- Business: submit profile for verification
CREATE OR REPLACE FUNCTION public.business_submit_for_verification(_brand_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_brand_manager(_brand_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.brand_business_details d WHERE d.brand_id = _brand_id
      AND coalesce(d.legal_name,'') <> '' AND coalesce(d.contact_name,'') <> '' AND coalesce(d.business_email,'') <> '' AND coalesce(d.phone,'') <> '') THEN
    RAISE EXCEPTION 'Complete legal name, contact person, business email and phone first';
  END IF;
  UPDATE public.brand_business_details SET submitted_for_review_at = now() WHERE brand_id = _brand_id;
  INSERT INTO public.verification_requests (subject_type, subject_id, requested_by, payload, status)
  VALUES ('business', _brand_id, auth.uid(), '{}'::jsonb, 'pending');
END $$;

-- Admin: set business status
CREATE OR REPLACE FUNCTION public.admin_set_business_status(_brand_id uuid, _status public.business_status, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.brands SET business_status = _status, status_reason = _reason,
    is_verified = CASE WHEN _status IN ('verified','partnership_pending','active_partner') THEN true ELSE is_verified END
  WHERE id = _brand_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'brand not found'; END IF;
  UPDATE public.verification_requests SET status = CASE WHEN _status = 'rejected' THEN 'rejected' ELSE 'approved' END,
    reviewed_by = auth.uid(), reviewed_at = now(), review_reason = _reason
  WHERE subject_type = 'business' AND subject_id = _brand_id AND status = 'pending';
END $$;

-- Business: apply for partnership
CREATE OR REPLACE FUNCTION public.business_apply_partnership(_brand_id uuid, _plan_id uuid, _notes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_brand_manager(_brand_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF NOT public.brand_is_commercial(_brand_id) THEN RAISE EXCEPTION 'Your business must be verified before applying'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.partnership_plans WHERE id = _plan_id AND is_active) THEN RAISE EXCEPTION 'plan not available'; END IF;
  IF EXISTS (SELECT 1 FROM public.partnerships WHERE brand_id = _brand_id AND status IN ('applied','approved','active')) THEN
    RAISE EXCEPTION 'You already have an open or active partnership';
  END IF;
  INSERT INTO public.partnerships (brand_id, plan_id, applicant_notes) VALUES (_brand_id, _plan_id, _notes) RETURNING id INTO _id;
  UPDATE public.brands SET business_status = 'partnership_pending' WHERE id = _brand_id AND business_status = 'verified';
  RETURN _id;
END $$;

-- Admin: decide partnership (approve → invoice for joining + first period fee)
CREATE OR REPLACE FUNCTION public.admin_decide_partnership(_partnership_id uuid, _approve boolean, _notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.partnerships%ROWTYPE; _plan public.partnership_plans%ROWTYPE; _amt numeric;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT * INTO _p FROM public.partnerships WHERE id = _partnership_id FOR UPDATE;
  IF NOT FOUND OR _p.status <> 'applied' THEN RAISE EXCEPTION 'application not pending'; END IF;
  SELECT * INTO _plan FROM public.partnership_plans WHERE id = _p.plan_id;
  IF _approve THEN
    UPDATE public.partnerships SET status = 'approved', admin_notes = _notes, decided_by = auth.uid(), decided_at = now() WHERE id = _p.id;
    _amt := _plan.joining_fee + _plan.recurring_fee;
    IF _amt > 0 THEN
      INSERT INTO public.invoices (brand_id, source_type, source_id, description, amount, currency, due_date)
      VALUES (_p.brand_id, 'partnership', _p.id, _plan.name || ' — joining fee + first ' || _plan.billing_period || ' fee', _amt, _plan.currency, current_date + 14);
    ELSE
      UPDATE public.partnerships SET status = 'active', starts_at = current_date,
        ends_at = (current_date + make_interval(months => _plan.duration_months))::date WHERE id = _p.id;
      UPDATE public.brands SET business_status = 'active_partner' WHERE id = _p.brand_id;
    END IF;
  ELSE
    UPDATE public.partnerships SET status = 'rejected', admin_notes = _notes, decided_by = auth.uid(), decided_at = now() WHERE id = _p.id;
    UPDATE public.brands SET business_status = 'verified' WHERE id = _p.brand_id AND business_status = 'partnership_pending';
  END IF;
  PERFORM public.log_admin_action('partnership_decision', jsonb_build_object('partnership_id', _p.id, 'approved', _approve));
END $$;

-- Business: respond to quotation (accept → invoice)
CREATE OR REPLACE FUNCTION public.business_respond_quotation(_quotation_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _q public.quotations%ROWTYPE;
BEGIN
  SELECT * INTO _q FROM public.quotations WHERE id = _quotation_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_brand_manager(_q.brand_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF _q.status <> 'sent' THEN RAISE EXCEPTION 'This quotation is no longer open'; END IF;
  IF _q.valid_until IS NOT NULL AND _q.valid_until < current_date THEN
    UPDATE public.quotations SET status = 'expired' WHERE id = _q.id; RAISE EXCEPTION 'This quotation has expired';
  END IF;
  UPDATE public.quotations SET status = CASE WHEN _accept THEN 'accepted' ELSE 'declined' END, responded_at = now() WHERE id = _q.id;
  IF _accept THEN
    INSERT INTO public.invoices (brand_id, source_type, source_id, description, amount, currency, due_date)
    VALUES (_q.brand_id, 'quotation', _q.id, _q.title, _q.total, _q.currency, current_date + 14);
    IF _q.campaign_id IS NOT NULL THEN
      UPDATE public.campaigns SET status = 'awaiting_payment' WHERE id = _q.campaign_id AND status IN ('quotation_pending','under_review','submitted');
    END IF;
    IF _q.event_id IS NOT NULL THEN
      UPDATE public.campus_event_requests SET status = 'awaiting_payment' WHERE id = _q.event_id AND status IN ('quotation_pending','under_review','submitted');
    END IF;
  END IF;
END $$;

-- Admin: issue quotation (moves linked request to quotation_pending)
CREATE OR REPLACE FUNCTION public.admin_issue_quotation(_brand_id uuid, _title text, _line_items jsonb, _total numeric,
  _valid_until date DEFAULT NULL, _notes text DEFAULT NULL, _campaign_id uuid DEFAULT NULL, _event_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF _total IS NULL OR _total < 0 THEN RAISE EXCEPTION 'invalid total'; END IF;
  INSERT INTO public.quotations (brand_id, campaign_id, event_id, title, line_items, total, valid_until, notes)
  VALUES (_brand_id, _campaign_id, _event_id, _title, COALESCE(_line_items, '[]'::jsonb), _total, _valid_until, _notes) RETURNING id INTO _id;
  IF _campaign_id IS NOT NULL THEN UPDATE public.campaigns SET status = 'quotation_pending' WHERE id = _campaign_id AND brand_id = _brand_id; END IF;
  IF _event_id IS NOT NULL THEN UPDATE public.campus_event_requests SET status = 'quotation_pending' WHERE id = _event_id AND brand_id = _brand_id; END IF;
  PERFORM public.log_admin_action('quotation_issued', jsonb_build_object('quotation_id', _id, 'brand_id', _brand_id, 'total', _total));
  RETURN _id;
END $$;

-- Admin: confirm or reject a recorded payment; reconcile invoice and activate partnership
CREATE OR REPLACE FUNCTION public.admin_review_payment(_payment_id uuid, _confirm boolean, _notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pay public.payments%ROWTYPE; _inv public.invoices%ROWTYPE; _paid numeric; _plan public.partnership_plans%ROWTYPE; _pt public.partnerships%ROWTYPE;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT * INTO _pay FROM public.payments WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND OR _pay.status <> 'pending' THEN RAISE EXCEPTION 'payment not pending'; END IF;
  UPDATE public.payments SET status = CASE WHEN _confirm THEN 'confirmed' ELSE 'rejected' END,
    confirmed_by = auth.uid(), confirmed_at = now(), notes = COALESCE(_notes, notes) WHERE id = _pay.id;
  IF _confirm THEN
    SELECT * INTO _inv FROM public.invoices WHERE id = _pay.invoice_id FOR UPDATE;
    SELECT COALESCE(sum(amount),0) INTO _paid FROM public.payments WHERE invoice_id = _inv.id AND status = 'confirmed';
    UPDATE public.invoices SET status = CASE WHEN _paid >= _inv.amount THEN 'paid'::public.invoice_status ELSE 'partially_paid'::public.invoice_status END WHERE id = _inv.id;
    IF _paid >= _inv.amount AND _inv.source_type = 'partnership' THEN
      SELECT * INTO _pt FROM public.partnerships WHERE id = _inv.source_id;
      SELECT * INTO _plan FROM public.partnership_plans WHERE id = _pt.plan_id;
      UPDATE public.partnerships SET status = 'active', starts_at = current_date,
        ends_at = (current_date + make_interval(months => _plan.duration_months))::date WHERE id = _pt.id AND status = 'approved';
      UPDATE public.brands SET business_status = 'active_partner' WHERE id = _inv.brand_id AND business_status IN ('verified','partnership_pending');
    END IF;
  END IF;
  PERFORM public.log_admin_action('payment_review', jsonb_build_object('payment_id', _pay.id, 'confirmed', _confirm, 'amount', _pay.amount));
END $$;

-- Tracking: dedup per user/campaign/placement/day; only active campaigns; rate limited
CREATE OR REPLACE FUNCTION public.record_ad_event(_campaign_id uuid, _placement text, _event_type text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _ok boolean;
BEGIN
  IF _uid IS NULL THEN RETURN false; END IF;
  IF _event_type NOT IN ('impression','view','click') OR length(coalesce(_placement,'')) NOT BETWEEN 1 AND 40 THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.campaigns WHERE id = _campaign_id AND status = 'active') THEN RETURN false; END IF;
  SELECT allowed INTO _ok FROM public.ai_usage_tick('ad_events', 120, 60);
  IF NOT _ok THEN RETURN false; END IF;
  INSERT INTO public.ad_events (campaign_id, placement, event_type, user_id, viewer_tribe_id)
  VALUES (_campaign_id, _placement, _event_type, _uid, public.user_tribe_id(_uid))
  ON CONFLICT DO NOTHING;
  RETURN FOUND;
END $$;

-- Analytics for a brand: totals + per-placement + per-university with k-anonymity (>=10 unique)
CREATE OR REPLACE FUNCTION public.brand_campaign_stats(_brand_id uuid, _campaign_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _res jsonb;
BEGIN
  IF NOT (public.is_brand_member(_brand_id) OR public.is_super_admin(auth.uid())) THEN RAISE EXCEPTION 'not authorized'; END IF;
  WITH ev AS (
    SELECT e.* FROM public.ad_events e JOIN public.campaigns c ON c.id = e.campaign_id
    WHERE c.brand_id = _brand_id AND (_campaign_id IS NULL OR c.id = _campaign_id))
  SELECT jsonb_build_object(
    'impressions', (SELECT count(*) FROM ev WHERE event_type = 'impression'),
    'views', (SELECT count(*) FROM ev WHERE event_type = 'view'),
    'clicks', (SELECT count(*) FROM ev WHERE event_type = 'click'),
    'unique_reach', (SELECT count(DISTINCT user_id) FROM ev),
    'by_placement', COALESCE((SELECT jsonb_agg(x) FROM (SELECT placement, count(*) FILTER (WHERE event_type='impression') impressions,
        count(*) FILTER (WHERE event_type='view') views, count(*) FILTER (WHERE event_type='click') clicks FROM ev GROUP BY placement) x), '[]'::jsonb),
    'by_university', COALESCE((SELECT jsonb_agg(y) FROM (SELECT t.name AS university, count(*) events, count(DISTINCT ev.user_id) uniques
        FROM ev JOIN public.tribes t ON t.id = ev.viewer_tribe_id GROUP BY t.name HAVING count(DISTINCT ev.user_id) >= 10) y), '[]'::jsonb),
    'daily', COALESCE((SELECT jsonb_agg(z ORDER BY z.day) FROM (SELECT day, count(*) FILTER (WHERE event_type='impression') impressions,
        count(*) FILTER (WHERE event_type='click') clicks FROM ev GROUP BY day) z), '[]'::jsonb),
    'spend', (SELECT COALESCE(sum(p.amount),0) FROM public.payments p WHERE p.brand_id = _brand_id AND p.status = 'confirmed')
  ) INTO _res;
  RETURN _res;
END $$;

-- Admin: allocate revenue for a campaign using a policy (records only; no payouts)
CREATE OR REPLACE FUNCTION public.admin_allocate_campaign_revenue(_campaign_id uuid, _policy_id uuid, _gross numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.revenue_share_policies%ROWTYPE; _op numeric; _sp numeric; _id uuid;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT * INTO _p FROM public.revenue_share_policies WHERE id = _policy_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'policy not found'; END IF;
  IF _gross IS NULL OR _gross < 0 THEN RAISE EXCEPTION 'invalid gross'; END IF;
  _op := round(_gross * _p.operating_cost_pct / 100, 2);
  _sp := round(_gross * _p.student_pool_pct / 100, 2);
  INSERT INTO public.campaign_reward_allocations (campaign_id, policy_id, gross_revenue, operating_cost, student_pool, mijedu_revenue)
  VALUES (_campaign_id, _policy_id, _gross, _op, _sp, _gross - _op - _sp) RETURNING id INTO _id;
  PERFORM public.log_admin_action('revenue_allocation', jsonb_build_object('campaign_id', _campaign_id, 'gross', _gross, 'student_pool', _sp));
  RETURN _id;
END $$;

-- ===== Storage policies for new private buckets (buckets created separately) =====
CREATE OR REPLACE FUNCTION public.can_access_brand_folder(_folder text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _b uuid;
BEGIN
  IF public.is_super_admin(auth.uid()) THEN RETURN true; END IF;
  BEGIN _b := _folder::uuid; EXCEPTION WHEN OTHERS THEN RETURN false; END;
  RETURN public.is_brand_member(_b);
END $$;
CREATE POLICY biz_files_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('business-contracts','campaign-materials') AND public.can_access_brand_folder((storage.foldername(name))[1]));
CREATE POLICY biz_files_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('business-contracts','campaign-materials') AND public.can_access_brand_folder((storage.foldername(name))[1]));
CREATE POLICY biz_files_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('business-contracts','campaign-materials') AND public.can_access_brand_folder((storage.foldername(name))[1]));

CREATE OR REPLACE FUNCTION public.validate_storage_upload()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  _mime   text   := lower(coalesce(new.metadata->>'mimetype', ''));
  _size   bigint := coalesce((new.metadata->>'size')::bigint, -1);
  _bucket text   := new.bucket_id;
  _allowed text[];
  _max_mb int;
begin
  case _bucket
    when 'avatars' then _max_mb := 5;
    when 'banners' then _max_mb := 5;
    when 'post-media' then _max_mb := 50;
    when 'course-documents' then _max_mb := 50;
    when 'support-attachments' then _max_mb := 10;
    when 'student-ids' then _max_mb := 10;
    when 'business-contracts' then _max_mb := 20;
    when 'campaign-materials' then _max_mb := 50;
    else raise exception 'uploads to bucket "%" are not allowed', _bucket;
  end case;
  if _size > (_max_mb * 1024 * 1024) then
    raise exception 'file exceeds % MB limit for bucket "%"', _max_mb, _bucket;
  end if;
  return new;
end;
$function$;

-- ===== Function grants =====
REVOKE EXECUTE ON FUNCTION public.is_brand_member(uuid), public.is_brand_manager(uuid), public.brand_is_commercial(uuid),
  public.log_admin_action(text, jsonb), public.business_submit_for_verification(uuid),
  public.admin_set_business_status(uuid, public.business_status, text), public.business_apply_partnership(uuid, uuid, text),
  public.admin_decide_partnership(uuid, boolean, text), public.business_respond_quotation(uuid, boolean),
  public.admin_issue_quotation(uuid, text, jsonb, numeric, date, text, uuid, uuid), public.admin_review_payment(uuid, boolean, text),
  public.record_ad_event(uuid, text, text), public.brand_campaign_stats(uuid, uuid),
  public.admin_allocate_campaign_revenue(uuid, uuid, numeric), public.can_access_brand_folder(text)
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.log_admin_action(text, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_brand_member(uuid), public.is_brand_manager(uuid), public.brand_is_commercial(uuid),
  public.business_submit_for_verification(uuid),
  public.admin_set_business_status(uuid, public.business_status, text), public.business_apply_partnership(uuid, uuid, text),
  public.admin_decide_partnership(uuid, boolean, text), public.business_respond_quotation(uuid, boolean),
  public.admin_issue_quotation(uuid, text, jsonb, numeric, date, text, uuid, uuid), public.admin_review_payment(uuid, boolean, text),
  public.record_ad_event(uuid, text, text), public.brand_campaign_stats(uuid, uuid),
  public.admin_allocate_campaign_revenue(uuid, uuid, numeric), public.can_access_brand_folder(text)
  TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.guard_brand_status(), public.guard_exclusivity(), public.guard_campaign(), public.guard_event(),
  public.audit_earnings_change(), public.touch_updated_at() FROM PUBLIC, anon, authenticated;
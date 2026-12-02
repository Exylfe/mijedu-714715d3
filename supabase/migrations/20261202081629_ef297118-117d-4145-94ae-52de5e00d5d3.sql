ALTER TABLE public.brands ADD COLUMN media_page_id uuid UNIQUE REFERENCES public.pages(id);
CREATE OR REPLACE FUNCTION public.is_brand_member(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM brands b WHERE b.id=_brand_id AND (b.user_id=auth.uid() OR EXISTS(SELECT 1 FROM entity_members m WHERE m.user_id=auth.uid() AND ((m.entity_type='brand' AND m.entity_id=b.id) OR (m.entity_type='page' AND m.entity_id=b.media_page_id))))) $$;
CREATE OR REPLACE FUNCTION public.is_brand_manager(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM brands b WHERE b.id=_brand_id AND (b.user_id=auth.uid() OR EXISTS(SELECT 1 FROM entity_members m WHERE m.user_id=auth.uid() AND m.team_role IN ('owner','admin','editor') AND ((m.entity_type='brand' AND m.entity_id=b.id) OR (m.entity_type='page' AND m.entity_id=b.media_page_id))))) $$;
CREATE OR REPLACE FUNCTION public.business_open_account(_page_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v uuid; p public.pages%ROWTYPE; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
IF _page_id IS NOT NULL THEN
 SELECT * INTO p FROM pages WHERE id=_page_id;
 IF NOT FOUND OR NOT(p.user_id=auth.uid() OR public.is_entity_member('page',p.id) OR public.is_super_admin(auth.uid())) THEN RAISE EXCEPTION 'not authorized'; END IF;
 SELECT id INTO v FROM brands WHERE media_page_id=p.id;
 IF v IS NULL THEN INSERT INTO brands(user_id,brand_name,media_page_id,industry,business_status,status) VALUES(p.user_id,p.name,p.id,'Media house','pending_verification','pending') RETURNING id INTO v; END IF;
ELSE
 SELECT id INTO v FROM brands WHERE user_id=auth.uid() LIMIT 1;
 IF v IS NULL THEN
 IF NOT EXISTS(SELECT 1 FROM profiles WHERE user_id=auth.uid() AND entity_application IN ('brand_pending','media_pending')) THEN RAISE EXCEPTION 'Apply through business registration first'; END IF;
 INSERT INTO brands(user_id,brand_name,business_status,status) SELECT auth.uid(),coalesce(entity_application_name,nickname),'pending_verification','pending' FROM profiles WHERE user_id=auth.uid() RETURNING id INTO v;
 END IF;
END IF; RETURN v; END $$;
REVOKE ALL ON FUNCTION public.business_open_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_open_account(uuid) TO authenticated,service_role;

CREATE TABLE public.ad_inventory_slots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ad_product_id uuid NOT NULL REFERENCES ad_products(id),tribe_id uuid REFERENCES tribes(id),name text NOT NULL,starts_at date NOT NULL,ends_at date NOT NULL,capacity integer NOT NULL CHECK(capacity>0),is_active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),CHECK(ends_at>=starts_at));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ad_inventory_slots TO authenticated; GRANT ALL ON public.ad_inventory_slots TO service_role;
ALTER TABLE public.ad_inventory_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY inventory_read ON ad_inventory_slots FOR SELECT TO authenticated USING(is_active OR is_super_admin(auth.uid()));
CREATE POLICY inventory_insert ON ad_inventory_slots FOR INSERT TO authenticated WITH CHECK(is_super_admin(auth.uid()));
CREATE POLICY inventory_update ON ad_inventory_slots FOR UPDATE TO authenticated USING(is_super_admin(auth.uid())) WITH CHECK(is_super_admin(auth.uid()));
CREATE POLICY inventory_delete ON ad_inventory_slots FOR DELETE TO authenticated USING(is_super_admin(auth.uid()));
CREATE INDEX inventory_product_period_idx ON ad_inventory_slots(ad_product_id,starts_at,ends_at); CREATE INDEX inventory_tribe_idx ON ad_inventory_slots(tribe_id);
CREATE TRIGGER inventory_touch BEFORE UPDATE ON ad_inventory_slots FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
ALTER TABLE campaigns ADD COLUMN inventory_slot_id uuid REFERENCES ad_inventory_slots(id); CREATE INDEX campaigns_inventory_idx ON campaigns(inventory_slot_id);

CREATE OR REPLACE FUNCTION public.guard_commercial_record() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.uid() IS NULL THEN RETURN NEW; END IF;
IF public.is_super_admin(auth.uid()) THEN
 PERFORM log_admin_action(TG_TABLE_NAME||'_'||lower(TG_OP),jsonb_build_object('record_id',NEW.id,'brand_id',to_jsonb(NEW)->>'brand_id')); RETURN NEW;
END IF;
IF TG_TABLE_NAME='partnerships' THEN
 IF TG_OP='INSERT' THEN IF NEW.status<>'applied' OR NEW.decided_by IS NOT NULL OR NEW.starts_at IS NOT NULL OR NEW.ends_at IS NOT NULL OR NEW.admin_notes IS NOT NULL THEN RAISE EXCEPTION 'Approval fields are administrator only'; END IF;
 ELSE IF (to_jsonb(NEW)-'applicant_notes'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'applicant_notes'-'updated_at') THEN RAISE EXCEPTION 'Partnership terms are administrator only'; END IF; END IF;
ELSIF TG_TABLE_NAME='contracts' THEN
 IF (to_jsonb(NEW)-'signed_document_path'-'business_signatory_name'-'business_signatory_title'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'signed_document_path'-'business_signatory_name'-'business_signatory_title'-'updated_at') THEN RAISE EXCEPTION 'Contract terms and acceptance are administrator only'; END IF;
 IF NEW.signed_document_path IS NOT NULL AND split_part(NEW.signed_document_path,'/',1)<>NEW.brand_id::text THEN RAISE EXCEPTION 'Document must belong to this business'; END IF;
END IF; RETURN NEW; END $$;
CREATE TRIGGER partnership_guard BEFORE INSERT OR UPDATE ON partnerships FOR EACH ROW EXECUTE FUNCTION guard_commercial_record();
CREATE TRIGGER contract_guard BEFORE UPDATE ON contracts FOR EACH ROW EXECUTE FUNCTION guard_commercial_record();

-- Validated workflows may perform their specific state transition; caller-supplied requests still pass guards.
DO $$ DECLARE f text; d text; BEGIN
 FOREACH f IN ARRAY ARRAY['business_respond_quotation(uuid,boolean)','business_apply_partnership(uuid,uuid,text)'] LOOP
 d:=pg_get_functiondef(f::regprocedure);
 d:=replace(d,'BEGIN',E'BEGIN\n PERFORM set_config(''mijedu.commercial_workflow'',''validated'',true);'); EXECUTE d;
 END LOOP;
END $$;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('guard_campaign()'::regprocedure);
 d:=replace(d,'BEGIN',E'BEGIN\n IF current_setting(''mijedu.commercial_workflow'',true)=''validated'' THEN RETURN NEW; END IF;');
 d:=replace(d,'NEW.brand_id := OLD.brand_id;',E'NEW.brand_id := OLD.brand_id;\n IF OLD.status <> ''draft'' AND (to_jsonb(NEW)-''status''-''updated_at'') IS DISTINCT FROM (to_jsonb(OLD)-''status''-''updated_at'') THEN RAISE EXCEPTION ''Only draft content can be edited''; END IF;'); EXECUTE d;
 d:=pg_get_functiondef('guard_event()'::regprocedure);
 d:=replace(d,'BEGIN',E'BEGIN\n IF current_setting(''mijedu.commercial_workflow'',true)=''validated'' THEN RETURN NEW; END IF;');
 d:=replace(d,'NEW.brand_id := OLD.brand_id;',E'NEW.brand_id := OLD.brand_id;\n IF (to_jsonb(NEW)-''status''-''updated_at'') IS DISTINCT FROM (to_jsonb(OLD)-''status''-''updated_at'') THEN RAISE EXCEPTION ''Submitted event content is locked; contact support to negotiate''; END IF;'); EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.guard_campaign_inventory() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s ad_inventory_slots%ROWTYPE; BEGIN
IF NEW.status IN('submitted','approved','scheduled','active') THEN
 IF NEW.start_date IS NULL OR NEW.end_date IS NULL OR NEW.ad_product_id IS NULL OR nullif(btrim(NEW.name),'') IS NULL THEN RAISE EXCEPTION 'Campaign dates, product and name are required'; END IF;
 IF NOT brand_is_commercial(NEW.brand_id) THEN RAISE EXCEPTION 'Business must be verified and not suspended'; END IF;
END IF;
IF NEW.status IN('approved','scheduled','active') THEN
 PERFORM pg_advisory_xact_lock(hashtext('commercial_inventory'));
 IF NEW.inventory_slot_id IS NOT NULL THEN
 SELECT * INTO s FROM ad_inventory_slots WHERE id=NEW.inventory_slot_id;
 IF NOT FOUND OR NOT s.is_active OR s.ad_product_id<>NEW.ad_product_id OR NEW.start_date<s.starts_at OR NEW.end_date>s.ends_at THEN RAISE EXCEPTION 'Inventory slot does not cover this campaign'; END IF;
 IF s.tribe_id IS NOT NULL AND NOT(s.tribe_id=ANY(NEW.target_tribe_ids)) THEN RAISE EXCEPTION 'Inventory university must match campaign targeting'; END IF;
 IF (SELECT count(*) FROM campaigns c WHERE c.inventory_slot_id=s.id AND c.id<>NEW.id AND c.status IN('approved','scheduled','active') AND daterange(c.start_date,c.end_date,'[]')&&daterange(NEW.start_date,NEW.end_date,'[]'))>=s.capacity THEN RAISE EXCEPTION 'Inventory slot is fully booked'; END IF;
 END IF;
END IF; RETURN NEW; END $$;
CREATE TRIGGER aaa_inventory_guard BEFORE INSERT OR UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION guard_campaign_inventory();

CREATE OR REPLACE FUNCTION public.guard_manual_payment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i invoices%ROWTYPE; BEGIN
SELECT * INTO i FROM invoices WHERE id=NEW.invoice_id FOR UPDATE;
IF NOT FOUND OR i.brand_id<>NEW.brand_id OR i.currency<>NEW.currency OR i.status='void' THEN RAISE EXCEPTION 'Invoice, business and currency must match'; END IF;
IF NEW.amount > i.amount-(SELECT coalesce(sum(amount),0) FROM payments WHERE invoice_id=i.id AND status IN('pending','confirmed')) THEN RAISE EXCEPTION 'Amount exceeds outstanding balance including pending payments'; END IF;
NEW.status:='pending'; NEW.confirmed_by:=NULL; NEW.confirmed_at:=NULL; NEW.recorded_by:=auth.uid(); RETURN NEW; END $$;
CREATE TRIGGER payment_guard BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION guard_manual_payment();
CREATE OR REPLACE FUNCTION public.guard_quote_links() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.campaign_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM campaigns WHERE id=NEW.campaign_id AND brand_id=NEW.brand_id) THEN RAISE EXCEPTION 'Campaign must belong to quotation business'; END IF;
IF NEW.event_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM campus_event_requests WHERE id=NEW.event_id AND brand_id=NEW.brand_id) THEN RAISE EXCEPTION 'Event must belong to quotation business'; END IF;
RETURN NEW; END $$;
CREATE TRIGGER quote_links BEFORE INSERT OR UPDATE ON quotations FOR EACH ROW EXECUTE FUNCTION guard_quote_links();

CREATE OR REPLACE FUNCTION public.can_manage_brand_folder(_folder text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN RETURN is_super_admin(auth.uid()) OR is_brand_manager(_folder::uuid); EXCEPTION WHEN invalid_text_representation THEN RETURN false; END $$;
DROP POLICY biz_files_insert ON storage.objects; DROP POLICY biz_files_delete ON storage.objects;
CREATE POLICY biz_files_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id IN('business-contracts','campaign-materials') AND can_manage_brand_folder((storage.foldername(name))[1]));
CREATE POLICY biz_files_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id IN('business-contracts','campaign-materials') AND can_manage_brand_folder((storage.foldername(name))[1]) AND NOT EXISTS(SELECT 1 FROM contracts WHERE status IN('signed','active') AND (document_path=name OR signed_document_path=name)));
REVOKE ALL ON FUNCTION can_manage_brand_folder(text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION can_manage_brand_folder(text) TO authenticated,service_role;

-- Linked ads can only be published by super admins, after campaign approval.
CREATE OR REPLACE FUNCTION public.guard_campaign_placement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.campaign_id IS NOT NULL THEN
 IF auth.uid() IS NOT NULL AND NOT is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Campaign placements require MIJEDU approval'; END IF;
 IF NEW.is_active AND NOT EXISTS(SELECT 1 FROM campaigns c WHERE c.id=NEW.campaign_id AND c.status='active' AND brand_is_commercial(c.brand_id)) THEN RAISE EXCEPTION 'Campaign must be active before publishing'; END IF;
END IF; RETURN NEW; END $$;
CREATE TRIGGER banner_campaign_guard BEFORE INSERT OR UPDATE ON banners FOR EACH ROW EXECUTE FUNCTION guard_campaign_placement();
CREATE TRIGGER promo_campaign_guard BEFORE INSERT OR UPDATE ON promoted_posts FOR EACH ROW EXECUTE FUNCTION guard_campaign_placement();
CREATE OR REPLACE FUNCTION public.sync_campaign_placements() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status<>'active' THEN UPDATE banners SET is_active=false WHERE campaign_id=NEW.id; UPDATE promoted_posts SET is_active=false WHERE campaign_id=NEW.id; END IF; RETURN NEW; END $$;
CREATE TRIGGER campaign_placement_sync AFTER UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION sync_campaign_placements();

CREATE OR REPLACE FUNCTION public.audit_commercial_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF is_super_admin(auth.uid()) THEN PERFORM log_admin_action(TG_TABLE_NAME||'_'||lower(TG_OP),jsonb_build_object('record_id',coalesce(to_jsonb(NEW)->>'id',to_jsonb(OLD)->>'id'))); END IF;
RETURN coalesce(NEW,OLD); END $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['partnership_plans','ad_products','ad_inventory_slots','contracts','invoices','revenue_share_policies','exclusivity_agreements'] LOOP EXECUTE format('CREATE TRIGGER commercial_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION audit_commercial_admin()',t); END LOOP; END $$;
REVOKE ALL ON FUNCTION guard_commercial_record(),guard_campaign_inventory(),guard_manual_payment(),guard_quote_links(),guard_campaign_placement(),sync_campaign_placements(),audit_commercial_admin() FROM PUBLIC,anon,authenticated;
-- Prevent business users from applying status changes directly to memberships.
DROP POLICY partnerships_update ON partnerships;
CREATE POLICY partnerships_update ON partnerships FOR UPDATE TO authenticated USING(is_super_admin(auth.uid())) WITH CHECK(is_super_admin(auth.uid()));
-- No automatic monetization activation is permitted through this portal.
CREATE OR REPLACE FUNCTION public.guard_reward_policy() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.is_enabled THEN RAISE EXCEPTION 'Monetization activation requires a separately approved payout and eligibility implementation'; END IF; RETURN NEW; END $$;
CREATE TRIGGER reward_policy_guard BEFORE INSERT OR UPDATE ON revenue_share_policies FOR EACH ROW EXECUTE FUNCTION guard_reward_policy();
REVOKE ALL ON FUNCTION guard_reward_policy() FROM PUBLIC,anon,authenticated;

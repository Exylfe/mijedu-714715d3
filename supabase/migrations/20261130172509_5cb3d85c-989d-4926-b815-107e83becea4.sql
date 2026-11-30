CREATE OR REPLACE FUNCTION public.business_submit_for_verification(_brand_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_brand_manager(_brand_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.brand_business_details d WHERE d.brand_id = _brand_id
      AND coalesce(d.legal_name,'') <> '' AND coalesce(d.contact_name,'') <> '' AND coalesce(d.business_email,'') <> '' AND coalesce(d.phone,'') <> '') THEN
    RAISE EXCEPTION 'Complete legal name, contact person, business email and phone first';
  END IF;
  UPDATE public.brand_business_details SET submitted_for_review_at = now() WHERE brand_id = _brand_id;
  IF NOT EXISTS (SELECT 1 FROM public.verification_requests WHERE subject_type = 'brand' AND subject_id = _brand_id AND status = 'pending') THEN
    INSERT INTO public.verification_requests (subject_type, subject_id, requested_by, payload, status)
    VALUES ('brand', _brand_id, auth.uid(), jsonb_build_object('kind','business_verification'), 'pending');
  END IF;
END $$;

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
  WHERE subject_type = 'brand' AND subject_id = _brand_id AND status = 'pending';
END $$;

CREATE INDEX IF NOT EXISTS ad_events_user_created_idx ON public.ad_events (user_id, created_at);
CREATE OR REPLACE FUNCTION public.record_ad_event(_campaign_id uuid, _placement text, _event_type text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN false; END IF;
  IF _event_type NOT IN ('impression','view','click') OR length(coalesce(_placement,'')) NOT BETWEEN 1 AND 40 THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.campaigns WHERE id = _campaign_id AND status = 'active') THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.ad_events WHERE user_id = _uid AND created_at > now() - interval '1 minute') >= 120 THEN RETURN false; END IF;
  INSERT INTO public.ad_events (campaign_id, placement, event_type, user_id, viewer_tribe_id)
  VALUES (_campaign_id, _placement, _event_type, _uid, public.user_tribe_id(_uid))
  ON CONFLICT DO NOTHING;
  RETURN FOUND;
END $$;
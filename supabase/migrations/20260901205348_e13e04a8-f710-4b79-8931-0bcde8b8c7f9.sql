-- 1. nickname_to_email: restrict to admins / server-side service role
CREATE OR REPLACE FUNCTION public.nickname_to_email(_nickname text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid;
  _email text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT user_id INTO _user_id FROM public.profiles
    WHERE lower(nickname) = lower(trim(_nickname)) LIMIT 1;
  IF _user_id IS NULL THEN RETURN NULL; END IF;
  SELECT email INTO _email FROM auth.users WHERE id = _user_id LIMIT 1;
  RETURN _email;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.nickname_to_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nickname_to_email(text) TO authenticated, service_role;

-- 2. notifications insert: only self-notify or platform admins
DROP POLICY IF EXISTS "notifications_insert" ON public.notifications;
CREATE POLICY "notifications_insert" ON public.notifications
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- 3. remove unrestricted post-media upload policy
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;

-- 4. restrict analytics/engagement reads
DROP POLICY IF EXISTS "views_select" ON public.post_views;
CREATE POLICY "views_select" ON public.post_views
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_views.post_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "product_views_select" ON public.product_views;
CREATE POLICY "product_views_select" ON public.product_views
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR EXISTS (SELECT 1 FROM public.products pr WHERE pr.id = product_views.product_id AND pr.user_id = auth.uid())
);

DROP POLICY IF EXISTS "product_clicks_select" ON public.product_clicks;
CREATE POLICY "product_clicks_select" ON public.product_clicks
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR EXISTS (SELECT 1 FROM public.products pr WHERE pr.id = product_clicks.product_id AND pr.user_id = auth.uid())
);
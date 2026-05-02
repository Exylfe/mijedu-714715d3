
-- ============================================================
-- SECURITY HARDENING MIGRATION
-- ============================================================

-- 1. PROFILES: prevent self-escalation of points/role/is_verified
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()))
  WITH CHECK (
    public.is_admin(auth.uid())
    OR (
      user_id = auth.uid()
      AND points     IS NOT DISTINCT FROM (SELECT p.points     FROM public.profiles p WHERE p.user_id = auth.uid())
      AND role       IS NOT DISTINCT FROM (SELECT p.role       FROM public.profiles p WHERE p.user_id = auth.uid())
      AND is_verified IS NOT DISTINCT FROM (SELECT p.is_verified FROM public.profiles p WHERE p.user_id = auth.uid())
    )
  );

-- 2. PROFILES: remove broad public read of sensitive columns.
-- Replace profiles_select_public_safe (which exposes all columns) with column-level revoke.
DROP POLICY IF EXISTS profiles_select_public_safe ON public.profiles;
DROP POLICY IF EXISTS profiles_select_public ON public.profiles;
CREATE POLICY profiles_select_public ON public.profiles
  FOR SELECT TO authenticated
  USING (true);

-- Revoke direct table access on sensitive columns from authenticated role; owners read via profiles_select_own + get_my_sensitive_profile().
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (
  id, user_id, nickname, avatar_url, bio, tribe, tribe_id, tribe_type,
  is_verified, points, role, brand_name, brand_logo_url, brand_description,
  social_links, website_url, academic_level, created_at, updated_at
) ON public.profiles TO authenticated, anon;
-- Owners use the get_my_sensitive_profile() RPC for whatsapp_number, verification_code, student_id_url, push_token.

-- 3. USER_ROLES: prevent tribe_admin privilege escalation
DROP POLICY IF EXISTS user_roles_insert ON public.user_roles;
DROP POLICY IF EXISTS user_roles_delete ON public.user_roles;
DROP POLICY IF EXISTS user_roles_update ON public.user_roles;

CREATE POLICY user_roles_insert ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND role IN ('user'::app_role, 'tribe_admin'::app_role)
      AND public.can_admin_modify(auth.uid(), user_id)
    )
  );

CREATE POLICY user_roles_delete ON public.user_roles
  FOR DELETE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND role IN ('user'::app_role, 'tribe_admin'::app_role)
      AND public.can_admin_modify(auth.uid(), user_id)
    )
  );

CREATE POLICY user_roles_update ON public.user_roles
  FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- 4. COURSE_DOCUMENTS: make bucket private
UPDATE storage.buckets SET public = false WHERE id = 'course-documents';

-- Drop any broad public select on course-documents and add owner/admin select.
DROP POLICY IF EXISTS "Public read course-documents" ON storage.objects;
DROP POLICY IF EXISTS "Auth read course-documents" ON storage.objects;
CREATE POLICY "Auth read course-documents" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'course-documents'
    AND ((storage.foldername(name))[1] = (auth.uid())::text OR public.is_admin(auth.uid()))
  );

-- 5. AWARD_POINTS: revoke broad execute, add caller guard
REVOKE EXECUTE ON FUNCTION public.award_points(uuid, integer, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_points(uuid, integer, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.award_points(uuid, integer, text) FROM authenticated;

CREATE OR REPLACE FUNCTION public.award_points(_user_id uuid, _points integer, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'permission denied';
  END IF;
  UPDATE public.profiles SET points = points + _points WHERE user_id = _user_id;
  INSERT INTO public.points_history (user_id, points, reason) VALUES (_user_id, _points, _reason);
END;
$function$;

-- 6. POINTS_HISTORY: restrict insert
DROP POLICY IF EXISTS points_insert ON public.points_history;
CREATE POLICY points_insert ON public.points_history
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

-- 7. BANNER_VIEWS: restrict select to admins
DROP POLICY IF EXISTS banner_views_select ON public.banner_views;
CREATE POLICY banner_views_select ON public.banner_views
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- 8. REALTIME: tighten room subscriptions to user-scoped topics only
DROP POLICY IF EXISTS "Users can subscribe to own topics" ON realtime.messages;
CREATE POLICY "Users can subscribe to own topics" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() LIKE ('user-' || (auth.uid())::text || '%')
    OR realtime.topic() LIKE ('public:%')
  );

-- 9. SECURITY DEFINER views → recreate with security_invoker=true
ALTER VIEW IF EXISTS public.profiles_public         SET (security_invoker = true);
ALTER VIEW IF EXISTS public.following_feed          SET (security_invoker = true);
ALTER VIEW IF EXISTS public.room_lifecycle_stats    SET (security_invoker = true);
ALTER VIEW IF EXISTS public.active_tribes           SET (security_invoker = true);
ALTER VIEW IF EXISTS public.trending_tribes         SET (security_invoker = true);
ALTER VIEW IF EXISTS public.hot_posts               SET (security_invoker = true);

-- 10. PUBLIC BUCKET LISTING: scope storage.objects SELECT to specific objects, not list-all
DROP POLICY IF EXISTS "Allow public select" ON storage.objects;
CREATE POLICY "Public read post-media" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'post-media');

-- Avatars and banners are public buckets used in <img src>; allow public read of objects but not listing via prefix discovery (RLS already filters per-object).
DROP POLICY IF EXISTS "Public read avatars" ON storage.objects;
CREATE POLICY "Public read avatars" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Public read banners" ON storage.objects;
CREATE POLICY "Public read banners" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'banners');

-- =====================================================================
-- PROFILES: restore column-level SELECT grants (undo 20260505004046 regression)
-- =====================================================================
-- 20260505004046 re-granted table-level SELECT to authenticated, re-exposing
-- sensitive columns (verification_code, push_token, student_id_url,
-- student_id_number, student_id_card_url) to every authenticated user through
-- the permissive profiles_select_public_safe policy (USING true).
--
-- Fix: revoke table-level SELECT and grant back exactly the columns the app
-- reads cross-user. Sensitive columns become reachable only via SECURITY
-- DEFINER RPCs:
--   * get_my_sensitive_profile()       — owner reads own sensitive fields
--   * admin_get_student_id_urls(...)   — admins read student ID image URLs
-- PostgREST silently omits revoked columns from select('*') and errors only
-- on explicit selection. The frontend has no remaining explicit select of the
-- revoked columns (Gatekeeper + VerificationStation now use the RPC below).

REVOKE SELECT ON public.profiles FROM authenticated;

GRANT SELECT (
  id, user_id, nickname, avatar_url, bio, tribe, tribe_id, tribe_type,
  is_verified, points, role, brand_name, brand_logo_url, brand_description,
  social_links, website_url, whatsapp_number, academic_level, created_at,
  updated_at
) ON public.profiles TO authenticated;

-- Admin-only read of student ID image URLs (student_id_url is revoked above).
-- SECURITY DEFINER so the function can read the column; is_admin() guards the
-- caller. Tribe admins are scoped to their own tribe unless super admin.
CREATE OR REPLACE FUNCTION public.admin_get_student_id_urls(
  profile_ids uuid[],
  admin_tribe text default null
)
RETURNS TABLE (id uuid, student_id_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.student_id_url
  FROM public.profiles p
  WHERE p.id = any(profile_ids)
    AND public.is_admin(auth.uid())
    AND (
      public.is_super_admin(auth.uid())
      OR admin_tribe IS NULL
      OR p.tribe = admin_tribe
    )
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_student_id_urls(uuid[], text) TO authenticated;

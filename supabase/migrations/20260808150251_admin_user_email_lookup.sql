-- =====================================================================
-- ADMIN USER EMAIL LOOKUP RPC
-- Spec: mijedu-roles-teams-implementation-spec.md §6.5 (super-admin roster)
-- 2026-08-08
--
-- Super admins need to add someone to the super-admin roster by email.
-- Querying auth.users directly from the frontend is not allowed, so this
-- RPC resolves an email to a user id. It is super_admin-gated (raises
-- 'not authorized' otherwise) and SECURITY DEFINER — the email is never
-- exposed to non-super-admins, so it cannot be used for enumeration.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_get_user_id_by_email(p_email text)
RETURNS uuid
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN (
    SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_user_id_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_get_user_id_by_email(text) TO authenticated;

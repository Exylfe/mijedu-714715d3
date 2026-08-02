-- =====================================================================
-- VERIFICATION & ADMIN WRITES: column-restricted + SECURITY DEFINER RPCs
-- =====================================================================
-- The profiles_update policy (user_id = auth.uid() OR is_admin) means ANY
-- user can flip their own is_verified / verification_code / student_id_url /
-- role / points directly via PostgREST — the verification gate was purely
-- client-side. Same class of hole on brands.is_verified (brands_update lets
-- the owner row self-approve). Fix: revoke UPDATE on the admin-only columns
-- and route every write through SECURITY DEFINER RPCs that re-check the
-- caller server-side (is_admin + tribe scope). SECURITY DEFINER runs as the
-- table owner, so the revoked columns remain reachable inside the RPCs.

-- 1. profiles: admin-only columns are no longer updatable via PostgREST.
--    (INSERT stays table-level: the signup flow writes the pending profile.)
REVOKE UPDATE (is_verified, verification_code, student_id_url, role, points)
  ON public.profiles FROM authenticated;

-- 2. brands: is_verified is admin-only (VerifiedEntitiesSection toggle).
REVOKE UPDATE (is_verified) ON public.brands FROM authenticated;

-- 3. Admin verification RPCs. Scope rule: super admins unrestricted; a
--    non-super admin MUST pass admin_tribe and can only touch that tribe.
CREATE OR REPLACE FUNCTION public.admin_set_verification(
  profile_id uuid,
  verified boolean,
  admin_tribe text default null
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF NOT public.is_super_admin(auth.uid()) AND admin_tribe IS NULL THEN
    RAISE EXCEPTION 'admin_tribe required';
  END IF;
  UPDATE public.profiles p
  SET is_verified = verified
  WHERE p.id = profile_id
    AND (public.is_super_admin(auth.uid()) OR p.tribe = admin_tribe);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile not found or not in your tribe';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_clear_student_id(
  profile_id uuid,
  admin_tribe text default null
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF NOT public.is_super_admin(auth.uid()) AND admin_tribe IS NULL THEN
    RAISE EXCEPTION 'admin_tribe required';
  END IF;
  UPDATE public.profiles p
  SET student_id_url = null
  WHERE p.id = profile_id
    AND (public.is_super_admin(auth.uid()) OR p.tribe = admin_tribe);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile not found or not in your tribe';
  END IF;
END;
$$;

-- VerifiedEntitiesSection is_verified toggle. Table name is allowlisted,
-- never interpolated from the client unchecked. tribes requires super admin
-- (matches tribes_update); brands / library_courses require admin (matches
-- their update policies).
CREATE OR REPLACE FUNCTION public.admin_set_entity_verified(
  table_name text,
  row_id uuid,
  value boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF table_name = 'tribes' THEN
    IF NOT public.is_super_admin(auth.uid()) THEN
      RAISE EXCEPTION 'not authorized';
    END IF;
    EXECUTE 'UPDATE public.tribes SET is_verified = $2 WHERE id = $1'
      USING row_id, value;
  ELSIF table_name = 'brands' THEN
    IF NOT public.is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'not authorized';
    END IF;
    EXECUTE 'UPDATE public.brands SET is_verified = $2 WHERE id = $1'
      USING row_id, value;
  ELSIF table_name = 'library_courses' THEN
    IF NOT public.is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'not authorized';
    END IF;
    EXECUTE 'UPDATE public.library_courses SET is_verified = $2 WHERE id = $1'
      USING row_id, value;
  ELSE
    RAISE EXCEPTION 'invalid table';
  END IF;
END;
$$;

-- Corporate/portal signup activation: the signup flow is the only place a
-- user sets their own is_verified, and only after the ID passes the portal's
-- own checks. The caller must own the profile and the ID must be unused.
-- Implemented independently of corporate_id_taken (which duplicates the
-- duplicate-ID check). NOTE (verified live 2026-08-01): corporate_id_taken
-- is safe — profiles.status IS created by migration 20260517233527
-- (text NOT NULL DEFAULT 'active') and the live column matches that
-- definition exactly, so fresh-clone creation of the SQL-language function
-- validates fine.
CREATE OR REPLACE FUNCTION public.corporate_activate_profile(
  _portal text,
  _student_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE portal_type = _portal
      AND lower(student_id_number) = lower(_student_id)
      AND user_id <> _uid
  ) THEN
    RAISE EXCEPTION 'duplicate_id';
  END IF;
  UPDATE public.profiles
  SET portal_type = _portal,
      student_id_number = _student_id,
      is_verified = true
  WHERE user_id = _uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile not found';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_verification(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_clear_student_id(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_entity_verified(text, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.corporate_activate_profile(text, text) TO authenticated;

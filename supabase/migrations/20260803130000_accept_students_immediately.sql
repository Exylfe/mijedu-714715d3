-- =====================================================================
-- TASK 1: accept new students immediately (drop the mandatory ID gate)
-- =====================================================================
-- Behaviour change only — no column/table/bucket/policy deletions.
--   * New signups land with is_verified = true (accepted right away).
--     Student ID is no longer a signup requirement; it stays an optional
--     profile field, readable only by the owner via get_my_student_id()
--     and by admins via the scoped RPCs.
--   * can_write_content() stops blocking unverified users. The server-side
--     "pending approval" gate (is_verified = false) that it enforced is
--     removed: all authenticated users with a profile may write content.
--     Legacy rows that somehow still carry is_verified = false are no
--     longer silently blocked.
--   * New: admin_get_student_id_numbers() lets a tribe admin read the ID
--     numbers of their own tribe's members (super admins unrestricted),
--     mirroring the existing admin_get_student_id_urls().

-- 1. handle_new_user → accept immediately (was is_verified = false)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _nickname text;
  _tribe text;
  _tribe_type text;
  _tribe_id uuid;
  _year int;
  _student_id text;
BEGIN
  _nickname := COALESCE(
    NEW.raw_user_meta_data ->> 'nickname',
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    split_part(NEW.email, '@', 1)
  );
  _tribe := NEW.raw_user_meta_data ->> 'tribe';
  _tribe_type := COALESCE(NEW.raw_user_meta_data ->> 'tribe_type', 'college');
  _student_id := NULLIF(upper(trim(NEW.raw_user_meta_data ->> 'student_id_number')), '');
  BEGIN
    _year := (NEW.raw_user_meta_data ->> 'year_of_study')::int;
  EXCEPTION WHEN OTHERS THEN _year := NULL;
  END;

  IF _tribe IS NOT NULL AND _tribe <> '' THEN
    SELECT id INTO _tribe_id FROM public.tribes WHERE name = _tribe LIMIT 1;
  END IF;
  IF _tribe_id IS NULL THEN
    BEGIN
      _tribe_id := (NEW.raw_user_meta_data ->> 'tribe_id')::uuid;
    EXCEPTION WHEN OTHERS THEN _tribe_id := NULL;
    END;
  END IF;

  INSERT INTO public.profiles (user_id, nickname, tribe, tribe_id, tribe_type, is_verified, year_of_study, student_id_number)
  VALUES (NEW.id, _nickname, _tribe, _tribe_id, _tribe_type, true, _year, _student_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- 2. can_write_content() → no longer gates on is_verified. All
--    authenticated users with a profile may write content.
CREATE OR REPLACE FUNCTION public.can_write_content()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid()
  );
$$;

-- 3. Tribe-scoped admin read of ID numbers (mirrors admin_get_student_id_urls).
--    Super admins unrestricted; tribe admins scoped to their own tribe.
CREATE OR REPLACE FUNCTION public.admin_get_student_id_numbers(
  profile_ids uuid[],
  admin_tribe text default null
)
RETURNS TABLE (id uuid, student_id_number text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.student_id_number
  FROM public.profiles p
  WHERE p.id = any(profile_ids)
    AND public.is_admin(auth.uid())
    AND (
      public.is_super_admin(auth.uid())
      OR admin_tribe IS NULL
      OR p.tribe = admin_tribe
    )
$$;

GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_student_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_student_id_numbers(uuid[], text) TO authenticated;
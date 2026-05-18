
-- 1. college_formats table
CREATE TABLE IF NOT EXISTS public.college_formats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  format_mask text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (college_id, format_mask)
);
ALTER TABLE public.college_formats ENABLE ROW LEVEL SECURITY;

CREATE POLICY college_formats_select ON public.college_formats
  FOR SELECT TO authenticated USING (true);

CREATE POLICY college_formats_insert ON public.college_formats
  FOR INSERT TO authenticated WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (public.is_admin(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.tribe_id = college_formats.college_id
    ))
  );

CREATE POLICY college_formats_update ON public.college_formats
  FOR UPDATE TO authenticated USING (
    public.is_super_admin(auth.uid())
    OR (public.is_admin(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.tribe_id = college_formats.college_id
    ))
  );

CREATE POLICY college_formats_delete ON public.college_formats
  FOR DELETE TO authenticated USING (
    public.is_super_admin(auth.uid())
    OR (public.is_admin(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.tribe_id = college_formats.college_id
    ))
  );

-- 2. profiles.year_of_study
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS year_of_study int;

-- Unique active student id per tribe
CREATE UNIQUE INDEX IF NOT EXISTS profiles_student_id_per_tribe_uidx
  ON public.profiles (tribe_id, lower(student_id_number))
  WHERE student_id_number IS NOT NULL AND tribe_id IS NOT NULL AND status <> 'revoked';

-- 3. handle_new_user — persist year + student id
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
  VALUES (NEW.id, _nickname, _tribe, _tribe_id, _tribe_type, false, _year, _student_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- 4. validate_id_against_masks
CREATE OR REPLACE FUNCTION public.validate_id_against_masks(_tribe_id uuid, _student_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _mask text;
  _regex text;
  _id text := upper(trim(_student_id));
BEGIN
  IF _tribe_id IS NULL OR _id IS NULL OR _id = '' THEN RETURN false; END IF;
  FOR _mask IN
    SELECT format_mask FROM public.college_formats WHERE college_id = _tribe_id
  LOOP
    -- Build regex: escape special chars, then replace X/x with [A-Za-z] and # with \d
    _regex := regexp_replace(_mask, '([.\^\$\*\+\?\(\)\[\]\{\}\|\\])', '\\\1', 'g');
    _regex := replace(_regex, 'X', '[A-Za-z]');
    _regex := replace(_regex, 'x', '[A-Za-z]');
    _regex := replace(_regex, '#', '[0-9]');
    IF _id ~ ('^' || _regex || '$') THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

-- 5. admin_lookup_student_id
CREATE OR REPLACE FUNCTION public.admin_lookup_student_id(_student_id text)
RETURNS TABLE (
  user_id uuid,
  nickname text,
  full_name text,
  email text,
  year_of_study int,
  student_id_number text,
  tribe text,
  tribe_id uuid,
  status text,
  is_verified boolean,
  avatar_url text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _admin uuid := auth.uid();
  _admin_tribe uuid;
  _id text := upper(trim(_student_id));
BEGIN
  IF _admin IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF NOT public.is_admin(_admin) THEN RAISE EXCEPTION 'permission denied'; END IF;

  IF public.is_super_admin(_admin) THEN
    RETURN QUERY
      SELECT p.user_id, p.nickname, p.full_name, u.email::text, p.year_of_study,
             p.student_id_number, p.tribe, p.tribe_id, p.status, p.is_verified, p.avatar_url
      FROM public.profiles p
      LEFT JOIN auth.users u ON u.id = p.user_id
      WHERE upper(trim(p.student_id_number)) = _id;
  ELSE
    SELECT tribe_id INTO _admin_tribe FROM public.profiles WHERE user_id = _admin LIMIT 1;
    RETURN QUERY
      SELECT p.user_id, p.nickname, p.full_name, u.email::text, p.year_of_study,
             p.student_id_number, p.tribe, p.tribe_id, p.status, p.is_verified, p.avatar_url
      FROM public.profiles p
      LEFT JOIN auth.users u ON u.id = p.user_id
      WHERE upper(trim(p.student_id_number)) = _id
        AND p.tribe_id = _admin_tribe;
  END IF;
END;
$$;

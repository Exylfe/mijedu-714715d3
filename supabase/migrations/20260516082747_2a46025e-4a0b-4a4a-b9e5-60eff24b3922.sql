
-- ===== TRIBE ROSTERS (student whitelist) =====
CREATE TABLE IF NOT EXISTS public.tribe_rosters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tribe_id uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  faculty text NOT NULL,
  program text NOT NULL,
  academic_year text NOT NULL,
  student_id_number text NOT NULL,
  full_name text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tribe_rosters_unique_idx
  ON public.tribe_rosters (tribe_id, lower(student_id_number));
CREATE INDEX IF NOT EXISTS tribe_rosters_lookup_idx
  ON public.tribe_rosters (tribe_id, lower(faculty), lower(program), lower(academic_year));

ALTER TABLE public.tribe_rosters ENABLE ROW LEVEL SECURITY;

CREATE POLICY tribe_rosters_select ON public.tribe_rosters
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY tribe_rosters_insert ON public.tribe_rosters
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.user_id = auth.uid() AND p.tribe_id = tribe_rosters.tribe_id
      )
    )
  );

CREATE POLICY tribe_rosters_delete ON public.tribe_rosters
  FOR DELETE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.user_id = auth.uid() AND p.tribe_id = tribe_rosters.tribe_id
      )
    )
  );

-- ===== CORPORATE WHITELIST =====
CREATE TABLE IF NOT EXISTS public.corporate_whitelist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code char(6) NOT NULL,
  company_name text NOT NULL,
  portal text NOT NULL CHECK (portal IN ('brand','media')),
  is_used boolean NOT NULL DEFAULT false,
  used_by uuid,
  used_at timestamptz,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS corporate_whitelist_unique_idx
  ON public.corporate_whitelist (lower(email), code);

ALTER TABLE public.corporate_whitelist ENABLE ROW LEVEL SECURITY;

CREATE POLICY corporate_whitelist_select ON public.corporate_whitelist
  FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY corporate_whitelist_insert ON public.corporate_whitelist
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY corporate_whitelist_delete ON public.corporate_whitelist
  FOR DELETE TO authenticated
  USING (public.is_super_admin(auth.uid()));

-- ===== PROFILES EXTENSIONS =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS student_id_number text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS faculty text,
  ADD COLUMN IF NOT EXISTS program text,
  ADD COLUMN IF NOT EXISTS academic_year text,
  ADD COLUMN IF NOT EXISTS portal_type text DEFAULT 'student',
  ADD COLUMN IF NOT EXISTS student_id_card_url text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_portal_type_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_portal_type_check
      CHECK (portal_type IN ('student','brand','media'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_nickname_lower_idx
  ON public.profiles (lower(nickname));

-- ===== SECURITY DEFINER FUNCTIONS =====

CREATE OR REPLACE FUNCTION public.verify_student_roster(
  _tribe_id uuid,
  _faculty text,
  _program text,
  _year text,
  _student_id text,
  _full_name text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tribe_rosters
    WHERE tribe_id = _tribe_id
      AND lower(trim(faculty)) = lower(trim(_faculty))
      AND lower(trim(program)) = lower(trim(_program))
      AND lower(trim(academic_year)) = lower(trim(_year))
      AND lower(trim(student_id_number)) = lower(trim(_student_id))
      AND lower(trim(full_name)) = lower(trim(_full_name))
  );
$$;

CREATE OR REPLACE FUNCTION public.nickname_to_email(_nickname text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _user_id uuid;
  _email text;
BEGIN
  SELECT user_id INTO _user_id FROM public.profiles
    WHERE lower(nickname) = lower(trim(_nickname)) LIMIT 1;
  IF _user_id IS NULL THEN RETURN NULL; END IF;
  SELECT email INTO _email FROM auth.users WHERE id = _user_id LIMIT 1;
  RETURN _email;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_corporate_code(_email text, _code text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _row public.corporate_whitelist%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;
  SELECT * INTO _row FROM public.corporate_whitelist
    WHERE lower(email) = lower(trim(_email))
      AND code = upper(trim(_code))
    LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;
  IF _row.is_used THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_used');
  END IF;
  UPDATE public.corporate_whitelist
    SET is_used = true, used_by = auth.uid(), used_at = now()
    WHERE id = _row.id;
  RETURN jsonb_build_object(
    'ok', true,
    'company_name', _row.company_name,
    'portal', _row.portal
  );
END;
$$;

-- ===== STORAGE: student-ids bucket =====
INSERT INTO storage.buckets (id, name, public)
VALUES ('student-ids', 'student-ids', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS student_ids_insert_own ON storage.objects;
CREATE POLICY student_ids_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'student-ids'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS student_ids_select_own ON storage.objects;
CREATE POLICY student_ids_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'student-ids'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR public.is_admin(auth.uid())
    )
  );

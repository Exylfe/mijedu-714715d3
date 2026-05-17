
-- C. Queue + capacity system
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS queue_position integer;

CREATE TABLE IF NOT EXISTS public.tribe_settings (
  tribe_id uuid PRIMARY KEY REFERENCES public.tribes(id) ON DELETE CASCADE,
  max_capacity integer NOT NULL DEFAULT 1000,
  current_active_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tribe_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tribe_settings_select ON public.tribe_settings;
CREATE POLICY tribe_settings_select ON public.tribe_settings
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tribe_settings_insert ON public.tribe_settings;
CREATE POLICY tribe_settings_insert ON public.tribe_settings
  FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS tribe_settings_update ON public.tribe_settings;
CREATE POLICY tribe_settings_update ON public.tribe_settings
  FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS tribe_settings_delete ON public.tribe_settings;
CREATE POLICY tribe_settings_delete ON public.tribe_settings
  FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));

-- D. Roster claim tracking
ALTER TABLE public.tribe_rosters
  ADD COLUMN IF NOT EXISTS claimed_by uuid,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz;

-- D. Relaxed 3-field verification
CREATE OR REPLACE FUNCTION public.verify_student_roster_v2(
  _tribe_id uuid, _student_id text, _full_name text, _program text
) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.tribe_rosters
  WHERE tribe_id = _tribe_id
    AND claimed_by IS NULL
    AND lower(trim(student_id_number)) = lower(trim(_student_id))
    AND (
      lower(trim(full_name)) ILIKE '%' || lower(trim(_full_name)) || '%'
      OR lower(trim(_full_name)) ILIKE '%' || lower(trim(full_name)) || '%'
    )
    AND (
      lower(trim(program)) ILIKE '%' || lower(trim(_program)) || '%'
      OR lower(trim(_program)) ILIKE '%' || lower(trim(program)) || '%'
    )
  LIMIT 1;
$$;

-- Enroll: claim roster slot, then either activate or queue
CREATE OR REPLACE FUNCTION public.enroll_student(
  _tribe_id uuid, _roster_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _settings public.tribe_settings%ROWTYPE;
  _next_pos int;
  _status text;
BEGIN
  IF _uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  -- Claim roster slot atomically
  UPDATE public.tribe_rosters
    SET claimed_by = _uid, claimed_at = now()
    WHERE id = _roster_id AND tribe_id = _tribe_id AND claimed_by IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_taken');
  END IF;

  -- Ensure settings row exists
  INSERT INTO public.tribe_settings (tribe_id) VALUES (_tribe_id)
    ON CONFLICT (tribe_id) DO NOTHING;

  SELECT * INTO _settings FROM public.tribe_settings
    WHERE tribe_id = _tribe_id FOR UPDATE;

  IF _settings.current_active_count < _settings.max_capacity THEN
    UPDATE public.tribe_settings
      SET current_active_count = current_active_count + 1, updated_at = now()
      WHERE tribe_id = _tribe_id;
    UPDATE public.profiles
      SET status = 'active', queue_position = NULL, tribe_id = _tribe_id
      WHERE user_id = _uid;
    _status := 'active';
    _next_pos := NULL;
  ELSE
    SELECT COALESCE(MAX(queue_position), 0) + 1 INTO _next_pos
      FROM public.profiles WHERE tribe_id = _tribe_id AND status = 'queued';
    UPDATE public.profiles
      SET status = 'queued', queue_position = _next_pos, tribe_id = _tribe_id
      WHERE user_id = _uid;
    _status := 'queued';
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', _status, 'queue_position', _next_pos);
END;
$$;

-- Admin: promote next queued users when capacity is freed/increased
CREATE OR REPLACE FUNCTION public.promote_queue(_tribe_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _settings public.tribe_settings%ROWTYPE;
  _promoted int := 0;
  _slot uuid;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'permission denied';
  END IF;
  SELECT * INTO _settings FROM public.tribe_settings
    WHERE tribe_id = _tribe_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;

  WHILE _settings.current_active_count < _settings.max_capacity LOOP
    SELECT user_id INTO _slot FROM public.profiles
      WHERE tribe_id = _tribe_id AND status = 'queued'
      ORDER BY queue_position ASC LIMIT 1;
    EXIT WHEN _slot IS NULL;

    UPDATE public.profiles
      SET status = 'active', queue_position = NULL
      WHERE user_id = _slot;
    UPDATE public.tribe_settings
      SET current_active_count = current_active_count + 1, updated_at = now()
      WHERE tribe_id = _tribe_id
      RETURNING * INTO _settings;
    _promoted := _promoted + 1;
  END LOOP;

  RETURN _promoted;
END;
$$;

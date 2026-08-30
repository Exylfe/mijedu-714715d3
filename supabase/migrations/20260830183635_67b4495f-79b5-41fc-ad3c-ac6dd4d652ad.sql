ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_active_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_profiles_last_active_at ON public.profiles (last_active_at DESC);

GRANT SELECT (last_active_at) ON public.profiles TO authenticated;
GRANT SELECT (last_active_at) ON public.profiles TO anon;

CREATE OR REPLACE FUNCTION public.update_last_active()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;
  UPDATE public.profiles SET last_active_at = now() WHERE user_id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_last_active() TO authenticated;

-- Read-only view of the caller's AI usage for a scope (does not increment).
CREATE OR REPLACE FUNCTION public.ai_usage_peek(p_scope text, p_window_seconds integer)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'permission denied';
  END IF;
  SELECT CASE
           WHEN u.window_start < now() - make_interval(secs => p_window_seconds) THEN 0
           ELSE u.count
         END
    INTO v_count
    FROM public.ai_usage u
   WHERE u.user_id = v_uid AND u.scope = p_scope;
  RETURN COALESCE(v_count, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.ai_usage_peek(text, integer) TO authenticated;
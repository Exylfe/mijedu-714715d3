REVOKE SELECT (student_id_number) ON public.profiles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.profile_id_taken(_tribe_id uuid, _student_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE tribe_id = _tribe_id
      AND lower(student_id_number) = lower(_student_id)
      AND COALESCE(status, '') <> 'revoked'
  );
$$;

GRANT EXECUTE ON FUNCTION public.profile_id_taken(uuid, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_student_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT student_id_number FROM public.profiles WHERE user_id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_my_student_id() TO authenticated;
CREATE OR REPLACE FUNCTION public.corporate_id_taken(_portal text, _student_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE portal_type = _portal
      AND lower(student_id_number) = lower(_student_id)
      AND COALESCE(status, '') <> 'revoked'
  );
$$;

GRANT EXECUTE ON FUNCTION public.corporate_id_taken(text, text) TO anon, authenticated;
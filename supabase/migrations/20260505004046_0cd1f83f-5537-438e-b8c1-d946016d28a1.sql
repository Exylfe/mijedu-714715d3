-- Restore SELECT grant on profiles for authenticated users.
-- The prior security migration limited columns and broke owner reads via .select('*').
-- RLS still controls row visibility (profiles_select_own + profiles_select_public).
GRANT SELECT ON public.profiles TO authenticated;
REVOKE SELECT ON public.profiles FROM anon;
REVOKE ALL ON FUNCTION public.update_last_active() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ai_usage_peek(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_last_active() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ai_usage_peek(text, integer) TO authenticated;
-- Fix ineffective column-level REVOKE on public.profiles.
-- Previous migration (20260808144928) issued column-level REVOKEs, but Postgres
-- table-level UPDATE grants take precedence over column-level REVOKEs, so those
-- revokes were no-ops. Here we revoke table-level UPDATE from authenticated and
-- re-grant UPDATE on the explicit allow-list of app-writable columns.
--
-- Sensitive / system columns intentionally NOT granted:
--   id, user_id, is_verified, points, role, created_at, updated_at, status,
--   queue_position, entity_application, entity_application_name, is_platform_owner
-- (RLS policy profiles_update additionally enforces that points/role/is_verified
-- cannot be changed except by admins.)

REVOKE UPDATE ON public.profiles FROM authenticated;

GRANT UPDATE (
  nickname,
  tribe,
  tribe_id,
  tribe_type,
  verification_code,
  student_id_url,
  academic_level,
  brand_name,
  brand_logo_url,
  brand_description,
  avatar_url,
  bio,
  social_links,
  whatsapp_number,
  website_url,
  push_token,
  terms_accepted_at,
  student_id_number,
  full_name,
  faculty,
  program,
  academic_year,
  portal_type,
  student_id_card_url,
  year_of_study
) ON public.profiles TO authenticated;

NOTIFY pgrst, 'reload schema';

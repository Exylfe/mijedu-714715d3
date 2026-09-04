CREATE OR REPLACE FUNCTION public.can_create_room(p_post_id uuid, p_created_by uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p_created_by = (SELECT auth.uid())
    AND (
      public.is_admin((SELECT auth.uid()))
      OR public.has_role((SELECT auth.uid()), 'vip_brand'::app_role)
      OR EXISTS (
        SELECT 1
        FROM public.posts p
        WHERE p.id = p_post_id
          AND p.user_id = (SELECT auth.uid())
      )
    );
$function$
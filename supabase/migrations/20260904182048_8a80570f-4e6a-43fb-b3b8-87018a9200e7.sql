-- Only the post owner or a super admin can create a room
CREATE OR REPLACE FUNCTION public.can_create_room(p_post_id uuid, p_created_by uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p_created_by = (SELECT auth.uid())
    AND (
      public.is_super_admin((SELECT auth.uid()))
      OR EXISTS (
        SELECT 1
        FROM public.posts p
        WHERE p.id = p_post_id
          AND p.user_id = (SELECT auth.uid())
      )
    );
$function$;

-- Ensure API roles can reach the tables (idempotent)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_messages TO authenticated;
GRANT ALL ON public.rooms TO service_role;
GRANT ALL ON public.room_messages TO service_role;
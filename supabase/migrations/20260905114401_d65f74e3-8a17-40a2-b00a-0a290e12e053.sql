CREATE OR REPLACE FUNCTION public.create_discussion_room(
  p_post_id uuid,
  p_title text,
  p_tribe text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_title IS NULL OR length(btrim(p_title)) = 0 THEN
    RAISE EXCEPTION 'Room title is required' USING ERRCODE = '22023';
  END IF;

  IF length(btrim(p_title)) > 100 THEN
    RAISE EXCEPTION 'Room title must be 100 characters or fewer' USING ERRCODE = '22023';
  END IF;

  IF NOT (
    public.is_super_admin(v_uid)
    OR EXISTS (
      SELECT 1
      FROM public.posts p
      WHERE p.id = p_post_id
        AND p.user_id = v_uid
        AND p.is_hidden = false
    )
  ) THEN
    RAISE EXCEPTION 'Only the post owner or a super admin can create a room' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.rooms r
    WHERE r.post_id = p_post_id
      AND r.is_active = true
  ) THEN
    RAISE EXCEPTION 'An active room already exists for this post' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.rooms (post_id, title, created_by, tribe)
  VALUES (p_post_id, btrim(p_title), v_uid, p_tribe)
  RETURNING id INTO v_room_id;

  RETURN v_room_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_discussion_room(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_discussion_room(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_discussion_room(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_discussion_room(uuid, text, text) TO service_role;
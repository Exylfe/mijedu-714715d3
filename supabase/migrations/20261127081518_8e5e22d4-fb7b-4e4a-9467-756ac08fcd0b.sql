-- ===== Helpers =====
CREATE OR REPLACE FUNCTION public.user_tribe_id(_uid uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(p.tribe_id, (SELECT t.id FROM public.tribes t WHERE t.name = p.tribe LIMIT 1))
  FROM public.profiles p WHERE p.user_id = _uid LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.current_user_tribe_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.user_tribe_id(auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.admin_tribe_ids(_uid uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tribe_id FROM public.user_roles WHERE user_id = _uid AND role = 'tribe_admin' AND tribe_id IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.is_campus_admin_for(_uid uuid, _tribe_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _tribe_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role = 'tribe_admin' AND tribe_id = _tribe_id)
$$;

CREATE OR REPLACE FUNCTION public.tribe_id_by_name(_name text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.tribes WHERE name = _name LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.can_read_post(_post_id uuid, _uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.posts p
    CROSS JOIN LATERAL (SELECT COALESCE(p.tribe_id, public.tribe_id_by_name(p.target_tribe), public.user_tribe_id(p.user_id)) AS tid) x
    WHERE p.id = _post_id AND _uid IS NOT NULL AND (
      p.user_id = _uid
      OR public.is_super_admin(_uid)
      OR public.is_campus_admin_for(_uid, x.tid)
      OR (NOT p.is_hidden AND (p.visibility = 'public' OR (x.tid IS NOT NULL AND x.tid = public.user_tribe_id(_uid))))
    ))
$$;

-- ===== Posts =====
DROP POLICY IF EXISTS posts_select ON public.posts;
CREATE POLICY posts_select ON public.posts FOR SELECT TO authenticated
USING (public.can_read_post(id, auth.uid()));

DROP POLICY IF EXISTS posts_update ON public.posts;
CREATE POLICY posts_update ON public.posts FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR public.is_super_admin(auth.uid())
       OR public.is_campus_admin_for(auth.uid(), COALESCE(tribe_id, public.tribe_id_by_name(target_tribe))))
WITH CHECK (user_id = auth.uid() OR public.is_super_admin(auth.uid())
       OR public.is_campus_admin_for(auth.uid(), COALESCE(tribe_id, public.tribe_id_by_name(target_tribe))));

DROP POLICY IF EXISTS posts_delete ON public.posts;
CREATE POLICY posts_delete ON public.posts FOR DELETE TO authenticated
USING (user_id = auth.uid() OR public.is_super_admin(auth.uid())
       OR public.is_campus_admin_for(auth.uid(), COALESCE(tribe_id, public.tribe_id_by_name(target_tribe))));

CREATE OR REPLACE FUNCTION public.enforce_post_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _tid uuid; _tname text;
BEGIN
  IF _uid IS NULL OR public.is_super_admin(_uid) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    _tid := public.user_tribe_id(NEW.user_id);
    SELECT name INTO _tname FROM public.tribes WHERE id = _tid;
    NEW.tribe_id := _tid;
    IF NEW.visibility = 'private' OR NEW.target_tribe IS NOT NULL THEN NEW.target_tribe := _tname; END IF;
    IF NEW.is_announcement AND NOT public.is_campus_admin_for(_uid, _tid) THEN
      RAISE EXCEPTION 'Only university admins can post announcements';
    END IF;
  ELSE
    NEW.tribe_id := OLD.tribe_id;
    NEW.target_tribe := OLD.target_tribe;
    IF NEW.is_announcement IS DISTINCT FROM OLD.is_announcement
       AND NOT public.is_campus_admin_for(_uid, OLD.tribe_id) THEN
      NEW.is_announcement := OLD.is_announcement;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_post_tenant ON public.posts;
CREATE TRIGGER trg_enforce_post_tenant BEFORE INSERT OR UPDATE ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.enforce_post_tenant();

-- ===== Comments / reactions =====
DROP POLICY IF EXISTS comments_select ON public.post_comments;
CREATE POLICY comments_select ON public.post_comments FOR SELECT TO authenticated
USING (public.can_read_post(post_id, auth.uid()));
DROP POLICY IF EXISTS comments_insert ON public.post_comments;
CREATE POLICY comments_insert ON public.post_comments FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND public.can_write_content() AND public.can_read_post(post_id, auth.uid()));

DROP POLICY IF EXISTS reactions_select ON public.post_reactions;
CREATE POLICY reactions_select ON public.post_reactions FOR SELECT TO authenticated
USING (public.can_read_post(post_id, auth.uid()));
DROP POLICY IF EXISTS reactions_insert ON public.post_reactions;
CREATE POLICY reactions_insert ON public.post_reactions FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND public.can_write_content() AND public.can_read_post(post_id, auth.uid()));

-- ===== Rooms =====
CREATE OR REPLACE FUNCTION public.can_access_room(_room_id uuid, _uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = _room_id AND _uid IS NOT NULL AND (
      r.created_by = _uid
      OR public.is_super_admin(_uid)
      OR public.is_campus_admin_for(_uid, public.tribe_id_by_name(r.tribe))
      OR (
        (r.post_id IS NULL OR public.can_read_post(r.post_id, _uid))
        AND (r.tribe IS NULL OR r.tribe = 'global'
             OR public.tribe_id_by_name(r.tribe) = public.user_tribe_id(_uid))
      )
    ))
$$;

CREATE OR REPLACE FUNCTION public.create_discussion_room(p_post_id uuid, p_title text, p_tribe text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room_id uuid; v_post public.posts%ROWTYPE; v_tribe text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF p_title IS NULL OR length(btrim(p_title)) = 0 THEN RAISE EXCEPTION 'Room title is required' USING ERRCODE = '22023'; END IF;
  IF length(btrim(p_title)) > 100 THEN RAISE EXCEPTION 'Room title must be 100 characters or fewer' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_post FROM public.posts WHERE id = p_post_id;
  IF NOT FOUND OR NOT (public.is_super_admin(v_uid) OR (v_post.user_id = v_uid AND v_post.is_hidden = false)) THEN
    RAISE EXCEPTION 'Only the post owner or a super admin can create a room' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rooms r WHERE r.post_id = p_post_id AND r.is_active) THEN
    RAISE EXCEPTION 'An active room already exists for this post' USING ERRCODE = '23505';
  END IF;
  IF v_post.visibility = 'public' THEN v_tribe := 'global';
  ELSE
    SELECT name INTO v_tribe FROM public.tribes
      WHERE id = COALESCE(v_post.tribe_id, public.tribe_id_by_name(v_post.target_tribe), public.user_tribe_id(v_post.user_id));
  END IF;
  INSERT INTO public.rooms (post_id, title, created_by, tribe)
  VALUES (p_post_id, btrim(p_title), v_uid, v_tribe) RETURNING id INTO v_room_id;
  RETURN v_room_id;
END $$;

-- ===== Stories =====
DROP POLICY IF EXISTS stories_select ON public.stories;
CREATE POLICY stories_select ON public.stories FOR SELECT TO authenticated
USING (
  user_id = auth.uid() OR public.is_super_admin(auth.uid())
  OR (expires_at > now() AND (
       tribe IS NULL OR tribe = 'global'
       OR public.tribe_id_by_name(tribe) = public.current_user_tribe_id()
       OR public.is_campus_admin_for(auth.uid(), public.tribe_id_by_name(tribe))))
);
DROP POLICY IF EXISTS stories_insert ON public.stories;
CREATE POLICY stories_insert ON public.stories FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND public.can_write_content()
  AND (tribe IS NULL OR tribe = 'global' OR public.is_super_admin(auth.uid())
       OR public.tribe_id_by_name(tribe) = public.current_user_tribe_id()));

-- ===== Course documents =====
DROP POLICY IF EXISTS courses_select ON public.course_documents;
CREATE POLICY courses_select ON public.course_documents FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_super_admin(auth.uid()) OR tribe IS NULL
  OR public.tribe_id_by_name(tribe) = public.current_user_tribe_id()
  OR public.is_campus_admin_for(auth.uid(), public.tribe_id_by_name(tribe)));

-- ===== Profiles: block self campus switching =====
CREATE OR REPLACE FUNCTION public.prevent_self_tribe_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin(auth.uid()) THEN RETURN NEW; END IF;
  IF OLD.tribe_id IS NOT NULL AND NEW.tribe_id IS DISTINCT FROM OLD.tribe_id THEN
    RAISE EXCEPTION 'You cannot change your university';
  END IF;
  IF OLD.tribe IS NOT NULL AND OLD.tribe <> '' AND NEW.tribe IS DISTINCT FROM OLD.tribe THEN
    RAISE EXCEPTION 'You cannot change your university';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_prevent_self_tribe_change ON public.profiles;
CREATE TRIGGER trg_prevent_self_tribe_change BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_self_tribe_change();

-- ===== Roles =====
DROP POLICY IF EXISTS user_roles_select ON public.user_roles;
CREATE POLICY user_roles_select ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_super_admin(auth.uid())
  OR public.is_campus_admin_for(auth.uid(), tribe_id)
  OR public.is_campus_admin_for(auth.uid(), public.user_tribe_id(user_id)));

-- ===== Storage: student IDs =====
CREATE OR REPLACE FUNCTION public.can_admin_view_user_folder(_folder text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _target uuid;
BEGIN
  IF public.is_super_admin(auth.uid()) THEN RETURN true; END IF;
  BEGIN _target := _folder::uuid; EXCEPTION WHEN OTHERS THEN RETURN false; END;
  RETURN public.is_campus_admin_for(auth.uid(), public.user_tribe_id(_target));
END $$;
DROP POLICY IF EXISTS student_ids_select_own ON storage.objects;
CREATE POLICY student_ids_select_own ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'student-ids' AND (
  (auth.uid())::text = (storage.foldername(name))[1]
  OR public.can_admin_view_user_folder((storage.foldername(name))[1])));

-- ===== Admin student-ID RPCs: scope from DB, not client =====
CREATE OR REPLACE FUNCTION public.admin_get_student_id_urls(profile_ids uuid[], admin_tribe text DEFAULT NULL)
RETURNS TABLE(id uuid, student_id_url text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.student_id_url FROM public.profiles p
  WHERE p.id = ANY(profile_ids) AND (
    public.is_super_admin(auth.uid())
    OR public.is_campus_admin_for(auth.uid(), COALESCE(p.tribe_id, public.tribe_id_by_name(p.tribe))))
$$;
CREATE OR REPLACE FUNCTION public.admin_get_student_id_numbers(profile_ids uuid[], admin_tribe text DEFAULT NULL)
RETURNS TABLE(id uuid, student_id_number text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.student_id_number FROM public.profiles p
  WHERE p.id = ANY(profile_ids) AND (
    public.is_super_admin(auth.uid())
    OR public.is_campus_admin_for(auth.uid(), COALESCE(p.tribe_id, public.tribe_id_by_name(p.tribe))))
$$;
CREATE OR REPLACE FUNCTION public.admin_set_verification(profile_id uuid, verified boolean, admin_tribe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles p SET is_verified = verified
  WHERE p.id = profile_id AND (public.is_super_admin(auth.uid())
    OR public.is_campus_admin_for(auth.uid(), COALESCE(p.tribe_id, public.tribe_id_by_name(p.tribe))));
  IF NOT FOUND THEN RAISE EXCEPTION 'profile not found or not in your tribe'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_clear_student_id(profile_id uuid, admin_tribe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles p SET student_id_url = NULL
  WHERE p.id = profile_id AND (public.is_super_admin(auth.uid())
    OR public.is_campus_admin_for(auth.uid(), COALESCE(p.tribe_id, public.tribe_id_by_name(p.tribe))));
  IF NOT FOUND THEN RAISE EXCEPTION 'profile not found or not in your tribe'; END IF;
END $$;

-- ===== Tighten function grants =====
REVOKE EXECUTE ON FUNCTION public.admin_get_student_id_urls(uuid[], text), public.admin_get_student_id_numbers(uuid[], text),
  public.admin_set_verification(uuid, boolean, text), public.admin_clear_student_id(uuid, text),
  public.admin_get_student_id(uuid), public.admin_lookup_student_id(text), public.admin_get_user_id_by_email(text),
  public.can_read_post(uuid, uuid), public.can_access_room(uuid, uuid), public.create_discussion_room(uuid, text, text),
  public.can_admin_view_user_folder(text), public.user_tribe_id(uuid), public.current_user_tribe_id(),
  public.admin_tribe_ids(uuid), public.is_campus_admin_for(uuid, uuid), public.tribe_id_by_name(text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_student_id_urls(uuid[], text), public.admin_get_student_id_numbers(uuid[], text),
  public.admin_set_verification(uuid, boolean, text), public.admin_clear_student_id(uuid, text),
  public.admin_get_student_id(uuid), public.admin_lookup_student_id(text), public.admin_get_user_id_by_email(text),
  public.can_read_post(uuid, uuid), public.can_access_room(uuid, uuid), public.create_discussion_room(uuid, text, text),
  public.can_admin_view_user_folder(text), public.user_tribe_id(uuid), public.current_user_tribe_id(),
  public.admin_tribe_ids(uuid), public.is_campus_admin_for(uuid, uuid), public.tribe_id_by_name(text)
  TO authenticated, service_role;
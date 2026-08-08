-- =====================================================================
-- ROLES, TEAM INVITES & OWNERSHIP — functions + policies (Part 2)
-- Spec: mijedu-roles-teams-implementation-spec.md §4
-- 2026-08-08
--
-- NOTE on user_roles INSERT/DELETE: RLS policies on the same table/command
-- are OR'd together, so a standalone "guardrail" policy would only weaken
-- the existing escalation guard (migration 20260502043401). The platform-
-- owner and tribe-owner guards are therefore folded INTO a single policy.
-- =====================================================================

-- ============ RLS helper functions ============

CREATE OR REPLACE FUNCTION public.is_platform_owner(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_platform_owner = true
) $$;

-- Is auth.uid() an owner/admin team member of this brand/page entity?
CREATE OR REPLACE FUNCTION public.is_entity_team_owner_or_admin(
  _entity_type public.entity_type,
  _entity_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.entity_members
  WHERE entity_type = _entity_type AND entity_id = _entity_id
    AND user_id = auth.uid() AND team_role IN ('owner','admin')
) $$;

-- Is auth.uid() any team member of this brand/page entity?
CREATE OR REPLACE FUNCTION public.is_entity_member(
  _entity_type public.entity_type,
  _entity_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.entity_members
  WHERE entity_type = _entity_type AND entity_id = _entity_id AND user_id = auth.uid()
) $$;

-- Is auth.uid() a tribe_admin of this tribe?
CREATE OR REPLACE FUNCTION public.is_tribe_admin_of(_tribe_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'tribe_admin' AND tribe_id = _tribe_id
) $$;

-- ============ 4.3 accept_entity_invite ============
-- Validates the token (pending + not expired) and joins the user to the
-- entity. Callable with an explicit acting user id (from the signup trigger)
-- or with the current session (in-app accept).
CREATE OR REPLACE FUNCTION public.accept_entity_invite(
  p_token uuid,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _invite public.entity_invites%ROWTYPE;
  _uid uuid := COALESCE(p_user_id, auth.uid());
  _tribe_name text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT * INTO _invite FROM public.entity_invites WHERE token = p_token;
  IF NOT FOUND OR _invite.status <> 'pending' OR _invite.expires_at <= now() THEN
    RAISE EXCEPTION 'invite_invalid';
  END IF;

  IF _invite.entity_type = 'tribe' THEN
    -- Tribes keep using user_roles; team_role on the invite is ignored for
    -- tribes (all tribe_admins are equal power). user_roles is UNIQUE
    -- (user_id, role), so a user who is already a tribe_admin elsewhere
    -- keeps their current tribe rather than being silently reassigned.
    SELECT name INTO _tribe_name FROM public.tribes WHERE id = _invite.entity_id;
    INSERT INTO public.user_roles (user_id, role, tribe_id, tribe)
    VALUES (_uid, 'tribe_admin', _invite.entity_id, _tribe_name)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    INSERT INTO public.entity_members (entity_type, entity_id, user_id, team_role, invited_by)
    VALUES (_invite.entity_type, _invite.entity_id, _uid, _invite.team_role, _invite.invited_by)
    ON CONFLICT (entity_type, entity_id, user_id)
    DO UPDATE SET team_role = EXCLUDED.team_role;
  END IF;

  UPDATE public.entity_invites SET status = 'accepted' WHERE id = _invite.id;

  RETURN jsonb_build_object(
    'ok', true,
    'entity_type', _invite.entity_type,
    'entity_id', _invite.entity_id,
    'team_role', _invite.team_role
  );
END;
$$;

-- ============ 4.2 promote_entity_application ============
-- super_admin only. Approve: turns a pending applicant into a real entity
-- (vip_brand + brands row / media_house + pages row) and records the
-- applicant as team_role='owner'. Reject or approve: clears the application.
CREATE OR REPLACE FUNCTION public.promote_entity_application(
  p_profile_id uuid,
  p_approve boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _profile public.profiles%ROWTYPE;
  _app_type text;
  _entity_type public.entity_type;
  _entity_id uuid;
  _entity_name text;
  _role public.app_role;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT * INTO _profile FROM public.profiles WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile not found';
  END IF;

  _app_type := _profile.entity_application;

  IF p_approve THEN
    IF _app_type = 'brand_pending' THEN
      _entity_type := 'brand';
      _role := 'vip_brand';
      _entity_name := COALESCE(
        NULLIF(trim(_profile.entity_application_name), ''),
        _profile.nickname || '''s Shop'
      );
      INSERT INTO public.brands (user_id, brand_name, is_active, status)
      VALUES (_profile.user_id, _entity_name, true, 'approved')
      RETURNING id INTO _entity_id;
    ELSIF _app_type = 'media_pending' THEN
      _entity_type := 'page';
      _role := 'media_house';
      _entity_name := COALESCE(
        NULLIF(trim(_profile.entity_application_name), ''),
        _profile.nickname || '''s Page'
      );
      INSERT INTO public.pages (user_id, name, is_active, status)
      VALUES (_profile.user_id, _entity_name, true, 'approved')
      RETURNING id INTO _entity_id;
    ELSE
      RAISE EXCEPTION 'no pending application';
    END IF;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (_profile.user_id, _role)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.entity_members (entity_type, entity_id, user_id, team_role)
    VALUES (_entity_type, _entity_id, _profile.user_id, 'owner');
  END IF;

  -- Clear the application either way so the applicant can re-apply later.
  UPDATE public.profiles
  SET entity_application = NULL, entity_application_name = NULL
  WHERE id = p_profile_id;

  RETURN jsonb_build_object(
    'ok', true,
    'approved', p_approve,
    'entity_type', _entity_type,
    'entity_id', _entity_id
  );
END;
$$;

-- ============ 4.1 handle_new_user (extended) ============
-- Adds the pending-entity branch (Brand/Media signup) and auto-accepts a
-- matching pending invite instead of creating an application. Student
-- signup is unchanged. New users remain is_verified = true (post Aug 3).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _nickname text;
  _tribe text;
  _tribe_type text;
  _tribe_id uuid;
  _year int;
  _student_id text;
  _portal text;
  _app_name text;
  _invite public.entity_invites%ROWTYPE;
BEGIN
  _nickname := COALESCE(
    NEW.raw_user_meta_data ->> 'nickname',
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    split_part(NEW.email, '@', 1)
  );
  _tribe := NEW.raw_user_meta_data ->> 'tribe';
  _tribe_type := COALESCE(NEW.raw_user_meta_data ->> 'tribe_type', 'college');
  _student_id := NULLIF(upper(trim(NEW.raw_user_meta_data ->> 'student_id_number')), '');
  _portal := COALESCE(NEW.raw_user_meta_data ->> 'portal_type', 'student');
  _app_name := NULLIF(trim(NEW.raw_user_meta_data ->> 'entity_application_name'), '');
  BEGIN
    _year := (NEW.raw_user_meta_data ->> 'year_of_study')::int;
  EXCEPTION WHEN OTHERS THEN _year := NULL;
  END;

  IF _tribe IS NOT NULL AND _tribe <> '' THEN
    SELECT id INTO _tribe_id FROM public.tribes WHERE name = _tribe LIMIT 1;
  END IF;
  IF _tribe_id IS NULL THEN
    BEGIN
      _tribe_id := (NEW.raw_user_meta_data ->> 'tribe_id')::uuid;
    EXCEPTION WHEN OTHERS THEN _tribe_id := NULL;
    END;
  END IF;

  IF _portal IN ('brand', 'media') THEN
    -- Pending applicant: not an entity yet. The name is free text typed at
    -- signup; nothing is validated against existing lists.
    INSERT INTO public.profiles (
      user_id, nickname, tribe, tribe_id, tribe_type, is_verified,
      year_of_study, student_id_number, portal_type,
      entity_application, entity_application_name
    )
    VALUES (
      NEW.id, _nickname, _tribe, _tribe_id, _tribe_type, true,
      _year, _student_id, _portal,
      CASE WHEN _portal = 'brand' THEN 'brand_pending' ELSE 'media_pending' END,
      _app_name
    )
    ON CONFLICT (user_id) DO NOTHING;
  ELSE
    INSERT INTO public.profiles (
      user_id, nickname, tribe, tribe_id, tribe_type, is_verified,
      year_of_study, student_id_number, portal_type
    )
    VALUES (
      NEW.id, _nickname, _tribe, _tribe_id, _tribe_type, true,
      _year, _student_id, 'student'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Invited user? Auto-accept the invite instead of creating an application.
  SELECT * INTO _invite FROM public.entity_invites
    WHERE lower(email) = lower(NEW.email)
      AND status = 'pending' AND expires_at > now()
    ORDER BY created_at ASC LIMIT 1;
  IF FOUND THEN
    UPDATE public.profiles
    SET entity_application = NULL, entity_application_name = NULL
    WHERE user_id = NEW.id;
    PERFORM public.accept_entity_invite(_invite.token, NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

-- ============ get_entity_invite (for /invite/:token page) ============
-- The token is the secret — returns the pending invite's public details
-- (entity name + role) without exposing invites to arbitrary readers.
CREATE OR REPLACE FUNCTION public.get_entity_invite(p_token uuid)
RETURNS TABLE (
  id uuid,
  entity_type text,
  entity_id uuid,
  entity_name text,
  email text,
  team_role text,
  expires_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT i.id,
         i.entity_type::text,
         i.entity_id,
         CASE i.entity_type
           WHEN 'brand' THEN (SELECT b.brand_name FROM public.brands b WHERE b.id = i.entity_id)
           WHEN 'page'  THEN (SELECT p.name      FROM public.pages  p WHERE p.id = i.entity_id)
           WHEN 'tribe' THEN (SELECT t.name      FROM public.tribes t WHERE t.id = i.entity_id)
         END AS entity_name,
         i.email,
         i.team_role::text,
         i.expires_at
  FROM public.entity_invites i
  WHERE i.token = p_token AND i.status = 'pending' AND i.expires_at > now()
$$;

-- ============ RLS policies for entity_members / entity_invites ============

-- Guardrail: Brand/Page owner rows can never be deleted; only owner/admin
-- members of the SAME entity may delete non-owner rows.
-- (folded AND, not a separate policy — RLS policies OR together, and a
--  standalone permissive policy would let anyone satisfy the delete)
CREATE POLICY no_brand_page_owner_removal ON public.entity_members
  FOR DELETE TO authenticated
  USING (
    team_role <> 'owner'
    AND (
      public.is_super_admin(auth.uid())
      OR public.is_entity_team_owner_or_admin(entity_type, entity_id)
    )
  );

CREATE POLICY entity_members_select ON public.entity_members
  FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_entity_member(entity_type, entity_id));

CREATE POLICY entity_members_update ON public.entity_members
  FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.is_entity_team_owner_or_admin(entity_type, entity_id))
  WITH CHECK (
    team_role <> 'owner'
    AND (public.is_super_admin(auth.uid()) OR public.is_entity_team_owner_or_admin(entity_type, entity_id))
  );

-- entity_invites: owner/admin of the target brand/page, tribe_admin of the
-- target tribe, or super_admin. (Invitees read their own invite + accept via
-- the get_entity_invite / accept_entity_invite RPCs.)
CREATE POLICY entity_invites_select ON public.entity_invites
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_entity_team_owner_or_admin(entity_type, entity_id)
    OR (entity_type = 'tribe' AND public.is_tribe_admin_of(entity_id))
  );
CREATE POLICY entity_invites_insert ON public.entity_invites
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR public.is_entity_team_owner_or_admin(entity_type, entity_id)
    OR (entity_type = 'tribe' AND public.is_tribe_admin_of(entity_id))
  );
CREATE POLICY entity_invites_update ON public.entity_invites
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_entity_team_owner_or_admin(entity_type, entity_id)
    OR (entity_type = 'tribe' AND public.is_tribe_admin_of(entity_id))
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR public.is_entity_team_owner_or_admin(entity_type, entity_id)
    OR (entity_type = 'tribe' AND public.is_tribe_admin_of(entity_id))
  );

-- ============ user_roles INSERT/DELETE (folded guardrails) ============
-- Replaces migration 20260502043401's policies with equivalent ones plus:
--   * super_admin rows: only the platform owner may add/remove them
--   * tribe_admin rows: the tribe's designated owner can never be removed
--     by another tribe_admin (super_admin still may, as platform authority)
-- IS DISTINCT FROM handles tribes without an owner (owner_id NULL) so
-- ordinary removals there still work.
DROP POLICY IF EXISTS user_roles_insert ON public.user_roles;
DROP POLICY IF EXISTS user_roles_delete ON public.user_roles;

CREATE POLICY user_roles_insert ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_super_admin(auth.uid())
      AND (role <> 'super_admin' OR public.is_platform_owner(auth.uid()))
    )
    OR (
      public.is_admin(auth.uid())
      AND role IN ('user'::app_role, 'tribe_admin'::app_role)
      AND public.can_admin_modify(auth.uid(), user_id)
    )
  );

CREATE POLICY user_roles_delete ON public.user_roles
  FOR DELETE TO authenticated
  USING (
    (
      public.is_super_admin(auth.uid())
      AND (role <> 'super_admin' OR public.is_platform_owner(auth.uid()))
    )
    OR (
      public.is_admin(auth.uid())
      AND role IN ('user'::app_role, 'tribe_admin'::app_role)
      AND public.can_admin_modify(auth.uid(), user_id)
      AND (
        role <> 'tribe_admin'
        OR user_id IS DISTINCT FROM (
          SELECT owner_id FROM public.tribes WHERE id = user_roles.tribe_id
        )
      )
    )
  );

-- ============ grants ============
GRANT EXECUTE ON FUNCTION public.is_platform_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_entity_team_owner_or_admin(public.entity_type, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_entity_member(public.entity_type, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tribe_admin_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_entity_invite(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.promote_entity_application(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_entity_invite(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;

NOTIFY pgrst, 'reload schema';

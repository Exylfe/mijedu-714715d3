-- RLS scoping for over-permissive policies (plan item: "Over-permissive policies").
-- Verified against every frontend call site (2026-08-01) — no app code changes
-- required. Sub-items resolved:
--
--  1. rooms / room_messages SELECT `USING (true)`   -> member-scoped. Any
--     authenticated user could read ALL private 1:1/group chat content before.
--     Access now follows the room's real visibility model, matching the
--     discovery query in Rooms.tsx: creator, admins, same-tribe members
--     (profiles.tribe text = rooms.tribe), 'global'/null-tribe rooms, and
--     post rooms when the post itself is visible to the viewer.
--  2. room_messages INSERT                        -> additionally requires
--     access to the room (a user can no longer post into a room they cannot
--     read). Kept the existing `user_id = auth.uid()` + `can_write_content()`
--     gate from 20260731210000.
--  3. product_categories INSERT/DELETE `WITH CHECK (true)` -> scoped to the
--     product owner. NOTE: the plan's literal "admin-only" would have broken
--     the shop flow (ProductForm + useCategories let brand owners link their
--     own products to categories); ownership scoping closes the hole (any
--     user could previously insert/delete arbitrary product-category links)
--     without breaking it.
--  4. notifications INSERT `WITH CHECK (true)`    -> recipient-scoped: self,
--     admins, or super-admins (the app legitimately notifies OTHER users
--     client-side — BrandProducts/ShopRequestForm notify super_admins,
--     StudentShopsAdmin/BrandCentreSection notify owners — so the plan's
--     literal "bind to auth.uid()" would have broken 4 call sites). Closes the
--     spoof vector (arbitrary user could drop fake notifications into any
--     user's inbox). Residual: regular users can still message super_admins
--     (same as today, spam-limited to admin inbox); actor_id stays unverified
--     metadata (message content is user-authored by design).

-- ---------------------------------------------------------------------------
-- 1. Rooms + room messages: member-scoped access
-- ---------------------------------------------------------------------------

-- Single source of truth for "can this user access this room?" — reused by the
-- rooms and room_messages policies. SECURITY DEFINER so the profiles/posts
-- subqueries resolve regardless of the caller's column grants.
CREATE OR REPLACE FUNCTION public.can_access_room(_room_id uuid, _uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = _room_id
      AND (
        r.created_by = _uid
        OR public.is_admin(_uid)
        OR r.tribe IS NULL
        OR r.tribe = 'global'
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.user_id = _uid AND p.tribe = r.tribe
        )
        OR EXISTS (
          SELECT 1 FROM public.posts pst
          WHERE pst.id = r.post_id
            AND (NOT pst.is_hidden OR pst.user_id = _uid OR public.is_admin(_uid))
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.can_access_room(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "rooms_select" ON public.rooms;
CREATE POLICY "rooms_select" ON public.rooms
  FOR SELECT TO authenticated
  USING (public.can_access_room(id, auth.uid()));

DROP POLICY IF EXISTS "room_messages_select" ON public.room_messages;
CREATE POLICY "room_messages_select" ON public.room_messages
  FOR SELECT TO authenticated
  USING (public.can_access_room(room_id, auth.uid()));

DROP POLICY IF EXISTS "room_messages_insert" ON public.room_messages;
CREATE POLICY "room_messages_insert" ON public.room_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.can_write_content()
    AND public.can_access_room(room_id, auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 2. Product categories: product-owner scoped
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "product_categories_insert" ON public.product_categories;
CREATE POLICY "product_categories_insert" ON public.product_categories
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (p.user_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "product_categories_delete" ON public.product_categories;
CREATE POLICY "product_categories_delete" ON public.product_categories
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (p.user_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Notifications: recipient-scoped (self / admin / super-admin)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "notifications_insert" ON public.notifications;
CREATE POLICY "notifications_insert" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR public.is_super_admin(user_id)
  );

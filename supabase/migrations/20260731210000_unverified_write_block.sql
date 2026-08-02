-- =====================================================================
-- UNVERIFIED USERS: block content writes server-side
-- =====================================================================
-- Today, "pending approval" is only enforced client-side (App.tsx routes
-- users without a verified profile to /pending). A user who signed up but
-- has not been verified yet (is_verified = false) can still call the
-- PostgREST API directly and INSERT posts, comments, reactions, stories,
-- rooms, room messages, products, brands, etc. This closes that hole:
-- every content-write policy now additionally requires can_write_content(),
-- which is false exactly when the caller's profile exists and is unverified.
--
-- Note: the plan doc's earlier "status = 'queued'" framing was based on a
-- schema that does not exist — profiles has no status column (verified by
-- reading every migration that touches public.profiles). The real pending
-- state is is_verified = false.
--
-- Deliberately NOT gated:
--   * profiles INSERT/UPDATE  — the signup flow writes the pending profile
--   * post_reports, notifications (self-notify only), product_views,
--     product_clicks, banner_views, post_views, points_history (tracking,
--     WITH CHECK (true)) — harmless or moderation-feedback
--   * support_threads / support_messages — a pre-approval user may need help

create or replace function public.can_write_content()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select
    public.is_super_admin(auth.uid())
    or public.is_admin(auth.uid())
    or not exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and p.is_verified = false
    );
$$;

-- posts
drop policy if exists "posts_insert" on public.posts;
create policy "posts_insert" on public.posts
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- post_comments
drop policy if exists "comments_insert" on public.post_comments;
create policy "comments_insert" on public.post_comments
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- post_reactions
drop policy if exists "reactions_insert" on public.post_reactions;
create policy "reactions_insert" on public.post_reactions
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- entity_follows
drop policy if exists "follows_insert" on public.entity_follows;
create policy "follows_insert" on public.entity_follows
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- stories
drop policy if exists "stories_insert" on public.stories;
create policy "stories_insert" on public.stories
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- rooms (admins already pass via can_write_content)
drop policy if exists "rooms_insert" on public.rooms;
create policy "rooms_insert" on public.rooms
  for insert to authenticated
  with check ((created_by = auth.uid() or public.is_admin(auth.uid())) and public.can_write_content());

-- room_messages
drop policy if exists "room_messages_insert" on public.room_messages;
create policy "room_messages_insert" on public.room_messages
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- brands
drop policy if exists "brands_insert" on public.brands;
create policy "brands_insert" on public.brands
  for insert to authenticated
  with check ((user_id = auth.uid() or public.is_admin(auth.uid())) and public.can_write_content());

-- products
drop policy if exists "products_insert" on public.products;
create policy "products_insert" on public.products
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- promoted_posts
drop policy if exists "promoted_insert" on public.promoted_posts;
create policy "promoted_insert" on public.promoted_posts
  for insert to authenticated
  with check ((user_id = auth.uid() or public.is_admin(auth.uid())) and public.can_write_content());

-- student_shops
drop policy if exists "shops_insert" on public.student_shops;
create policy "shops_insert" on public.student_shops
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

-- course_documents
drop policy if exists "courses_insert" on public.course_documents;
create policy "courses_insert" on public.course_documents
  for insert to authenticated
  with check (user_id = auth.uid() and public.can_write_content());

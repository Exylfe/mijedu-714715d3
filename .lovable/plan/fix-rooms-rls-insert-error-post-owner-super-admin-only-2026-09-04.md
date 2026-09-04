# Fix "rooms" RLS Insert Error — Post Owner + Super Admin Only

## Root cause

The room-creation rule lives in the `can_create_room(post_id, created_by)` database function, used by the `rooms` INSERT policy. It currently allows **tribe admins and brand partners** (`is_admin` includes `tribe_admin`, plus a `vip_brand` check) — not what you want, and the UI and database disagree about who may create a room:

- Database allows: super admin, tribe admin, brand partner, post owner.
- App UI shows the button only to: admins and brand partners (never the post owner).

On top of that, the `rooms` and `room_messages` tables show **no table-level grants** in the permissions catalog, which can block inserts before the policy even runs.

## The fix (way forward)

A room can be created by **the post owner** or **a super admin** — nobody else.

### 1. Database migration

- Redefine `public.can_create_room(p_post_id, p_created_by)` to return true only when:
  - `p_created_by = auth.uid()`, AND
  - the caller is a super admin (`is_super_admin`) OR the caller owns the post (`posts.user_id = auth.uid()`).
- Keep the existing INSERT policy `Post owners and super admins can create rooms` (it already calls this function, so updating the function updates the rule).
- Add idempotent grants so the API can reach the tables:
  - `GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO authenticated;`
  - `GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_messages TO authenticated;`
  - `GRANT ALL ON public.rooms, public.room_messages TO service_role;`

### 2. Frontend alignment (`src/components/PostCard.tsx`)

- Change `canCreateRoom` so the "Create Room" button appears only for:
  - the post's owner (`post.user_id === user.id`), or
  - a super admin (`isSuperAdmin`).
- Keep the engagement-threshold display rule for super admins, but post owners can always create a room on their own post.
- Keep the insert passing `created_by: user.id` and `post_id: post.id` (already correct).

### 3. Verify end-to-end

- Signed-in user creates a Discussion Room from the Tribe feed on their own post — succeeds, navigates to the room.
- A non-owner, non-super-admin (tribe admin / brand partner / regular member) does not see the button and would be rejected by the policy.

## Technical details

- Files: new migration via migration tool; edit `src/components/PostCard.tsx` (~line 116-119 `canCreateRoom`).
- No changes to `can_access_room` (joining/reading rooms) — that rule already handles creator, admins, tribe and global rooms correctly.
  4. the rooms should also look like whats app groups with avater and more remember to make sure that exist 
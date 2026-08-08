# Mijedu — Roles, Team Invites & Ownership System
### Implementation spec for AI coding agent

**Stack:** Supabase (Postgres + Supabase Auth + RLS) backend, existing frontend uses `useUserRole.ts` to resolve role priority.

**Goal of this task:** extend the current role system so that:
1. Students, Brands, and Media Hubs can sign up separately, but Brand/Media start as pending applicants, not entities.
2. A `super_admin` reviews and promotes pending applicants into real entities.
3. Every entity (platform, tribe, brand, page) has exactly one non-removable **owner**, and owners can invite **team members** ("workers") with scoped permissions who can be removed but never delete the owner.
4. Team member signup/login never asks for tribe or entity-name fields — invited users join an existing entity, they don't create one.

Read this entire document before making changes. Work through the "Tasks" section in order — later tasks depend on earlier ones existing.

---

## 1. Current schema (context — do not recreate)

- `profiles` — one row per authenticated user (Supabase `auth.users` id as PK), created by `handle_new_user` trigger on signup.
- `user_roles` — `(user_id, role)` rows. `app_role` enum: `user | tribe_admin | super_admin | vip_brand`.
- Frontend role priority (`src/hooks/useUserRole.ts`): `super_admin > tribe_admin > vip_brand > user`.
- `tribes` table exists; `tribe_admin` rows reference `tribe_id`.
- `can_write_content()` RLS function — only requires "has a profile" (post Aug 3 migration, verification no longer gates writing).
- `is_same_tribe_admin()` — restricts tribe_admins to their own tribe.
- Existing hardcoded `super_admin` user id: `2a38112a-2371-4eea-b8f6-73adee211d94`.
- `vip_brand` promotion currently auto-creates a shop named `nickname + "'s Shop"`.

## 2. New concepts being introduced

| Concept | Purpose |
|---|---|
| `entity_application` | A pending request to become a Brand or Media Hub owner. Not a role. Not an entity yet. |
| `media_house` role | New `app_role` enum value, same tier as `vip_brand` (entity-ownership marker, `isAdmin = false`). Auto-creates a Page on promotion. |
| Platform owner | Exactly one permanent super_admin who can manage the super_admin roster. All other super_admins have identical operational power. |
| Tribe owner | The tribe_admin who founded/first-owned a tribe. Removable-proof, but otherwise equal power to other tribe_admins in that tribe. |
| Brand/Page owner | Set automatically on promotion. Can invite team members, cannot be removed by them. |
| `entity_members` | Team membership table for **brand/page** teams only (tribes use existing `user_roles`, see §5). |
| `entity_invites` | Shared invite table used for brand, page, **and** tribe referrals. |

---

## 3. Database migrations

Run in this order.

### 3.1 Add `media_house` role
```sql
alter type app_role add value 'media_house';
```

### 3.2 Entity application fields (pending Brand/Media applicants)
```sql
alter table profiles
  add column entity_application text
    check (entity_application in ('brand_pending','media_pending')) default null,
  add column entity_application_name text default null;
```
- `entity_application_name` is free text typed at signup (org/hub name). Not validated against any existing list — the entity doesn't exist yet.
- Both columns are cleared (`null`) automatically when the applicant is approved (see §3.6) or when a super_admin promotion via bootstrap happens (see §4).

### 3.3 Platform ownership
```sql
alter table profiles add column is_platform_owner boolean not null default false;

-- enforce exactly one owner ever
create unique index one_platform_owner_idx
  on profiles(is_platform_owner) where is_platform_owner = true;

-- one-time backfill of the existing hardcoded super_admin
update profiles set is_platform_owner = true
  where id = '2a38112a-2371-4eea-b8f6-73adee211d94';
```

### 3.4 Tribe ownership
```sql
alter table tribes add column owner_id uuid references profiles(id);

-- one-time backfill: earliest tribe_admin per tribe becomes owner
update tribes t set owner_id = (
  select ur.user_id from user_roles ur
  where ur.role = 'tribe_admin' and ur.tribe_id = t.id
  order by ur.created_at asc limit 1
);
```

### 3.5 Shared enums for invites/teams
```sql
create type entity_type as enum ('brand', 'page', 'tribe');
create type team_role as enum ('owner', 'admin', 'editor', 'viewer');
```

### 3.6 `entity_invites` (shared by brand, page, tribe)
```sql
create table entity_invites (
  id uuid primary key default gen_random_uuid(),
  entity_type entity_type not null,
  entity_id uuid not null,
  email text not null,
  team_role team_role not null default 'editor',
  invited_by uuid not null references profiles(id),
  status text not null default 'pending'
    check (status in ('pending','accepted','expired','revoked')),
  token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create index entity_invites_token_idx on entity_invites(token);
create index entity_invites_email_idx on entity_invites(email);
```

### 3.7 `entity_members` (brand/page team membership only — tribes keep using `user_roles`)
```sql
create table entity_members (
  id uuid primary key default gen_random_uuid(),
  entity_type entity_type not null check (entity_type in ('brand','page')),
  entity_id uuid not null,
  user_id uuid not null references profiles(id),
  team_role team_role not null,
  invited_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (entity_type, entity_id, user_id)
);
```

### 3.8 RLS guardrails — owners can never be removed

```sql
-- Brand/Page: block deleting the row where team_role = 'owner'.
-- Only owner/admin members of the SAME entity may delete non-owner rows.
create policy no_brand_page_owner_removal on entity_members
  for delete using (
    team_role <> 'owner'
    and exists (
      select 1 from entity_members em2
      where em2.entity_type = entity_members.entity_type
        and em2.entity_id = entity_members.entity_id
        and em2.user_id = auth.uid()
        and em2.team_role in ('owner','admin')
    )
  );

-- Platform: only the platform owner may insert/delete super_admin rows.
create policy manage_super_admins_insert on user_roles
  for insert with check (
    role <> 'super_admin'
    or (select is_platform_owner from profiles where id = auth.uid())
  );

create policy manage_super_admins_delete on user_roles
  for delete using (
    role <> 'super_admin'
    or (select is_platform_owner from profiles where id = auth.uid())
  );

-- Tribe: block removing the tribe's designated owner_id from tribe_admin.
create policy no_tribe_owner_removal on user_roles
  for delete using (
    role <> 'tribe_admin'
    or user_id <> (select owner_id from tribes where id = user_roles.tribe_id)
  );
```

**Also add standard RLS on `entity_invites` and `entity_members`:**
- `entity_invites`: insert/select/update allowed only to users who are `owner` or `admin` team_role for that `entity_id` (brand/page), or `tribe_admin` for that `entity_id` (tribe), or `super_admin`.
- `entity_members`: select allowed to members of the same entity + super_admin; insert only via the acceptance function (§4.3), not directly by clients.

---

## 4. Functions / triggers to write

### 4.1 `handle_new_user` — extend existing trigger
When a new profile is created, in addition to existing logic:
- If signup came from the **Brand tab**: set `entity_application = 'brand_pending'`, `entity_application_name = <typed name>`.
- If signup came from the **Media Hub tab**: set `entity_application = 'media_pending'`, `entity_application_name = <typed name>`.
- If signup came from the **Student tab**: unchanged (tribe_id assignment as today).
- If the new user's email matches a `pending` row in `entity_invites`: do **not** set `entity_application`. Instead, immediately process the invite acceptance (call `accept_entity_invite`, see §4.3) after profile creation.

### 4.2 `promote_entity_application(applicant_id uuid, approve boolean)` — super_admin only
Callable only by `super_admin`. On approve:
- If `entity_application = 'brand_pending'`: insert `user_roles(user_id, role='vip_brand')`, create the shop row using `entity_application_name` as the name (fallback to `nickname + "'s Shop"` if null/blank), insert an `entity_members` row for this user as `team_role='owner'` on the new `entity_id`.
- If `entity_application = 'media_pending'`: same pattern for `media_house` role / Page entity.
- Clear `entity_application` and `entity_application_name` to null either way (approved or rejected).

### 4.3 `accept_entity_invite(token uuid)` — called on signup or in-app accept
- Look up `entity_invites` by token; validate `status = 'pending'` and not expired.
- Branch by `entity_type`:
  - `'brand'` / `'page'` → insert into `entity_members (entity_type, entity_id, user_id, team_role, invited_by)` using the invite's `team_role`.
  - `'tribe'` → insert into `user_roles (user_id, role='tribe_admin', tribe_id=entity_id)`. (Tribe admins are equal-power regardless of invite's `team_role` value — ignore it for tribes, keep it only for the invite record.)
- Set `entity_invites.status = 'accepted'`.
- Must run as `security definer` or via RLS policy allowing the invited user to update their own invite row.

### 4.4 Bootstrap script — first super_admin (run manually once, not app code)
```sql
-- Run manually in Supabase SQL editor after the founder account signs up normally.
insert into user_roles (user_id, role) values ('<their-uuid>', 'super_admin');

update profiles
set entity_application = null, entity_application_name = null
where id = '<their-uuid>';
```
Do not build a UI for this — it is a one-time manual operation. All subsequent super_admin promotions go through an in-app panel restricted to `is_platform_owner = true` (build in §6).

---

## 5. Why tribes don't use `entity_members`

Tribes keep using the existing `user_roles` + `tribe_id` model because:
- `is_same_tribe_admin()` and other existing RLS already key off `user_roles`.
- All tribe_admins in a tribe have **equal power** (per product decision) — there's no admin/editor/viewer distinction to model, only owner-vs-not (for the non-removal guardrail).
- Migration 20260502043401 (tribe_admins can't self-escalate) must continue to apply unchanged.

`entity_invites` is still reused for tribes (so referral UI/copy can be shared), but acceptance always inserts into `user_roles`, never `entity_members`.

---

## 6. Frontend changes required

### 6.1 Signup forms (Student / Brand / Media Hub tabs)
- **Student tab:** keep dropdown, but it must list **universities only**. Remove "Media & Influencer Hubs" and "Corporate Brands" sections from this dropdown's data source entirely.
- **Brand tab:** remove the "Brand" dropdown and "ID Number" field. Replace with a single text input: `Organization name` (maps to `entity_application_name`).
- **Media Hub tab:** remove the "Media Hub" dropdown and "ID Number" field. Replace with a single text input: `Media Hub name` (maps to `entity_application_name`).
- All three tabs submit through the same Supabase Auth signup call; only the extra field + `entity_application` value differs.

### 6.2 Sign In
- Collapse the per-tab "Sign In" buttons into **one shared Sign In screen** (email/password + "Continue with Google") used by everyone — students, pending applicants, brand/page owners, team members, tribe_admin, super_admin. Role/entity is resolved post-auth via `useUserRole.ts`, not chosen at login.
- Retire the older duplicate "Sign in to Mijedu" screen (with the "Use the new MIJEDU Portal" link) once the shared screen is live — do not maintain two sign-in UIs.

### 6.3 Pending applicant state (Brand/Media, post-signup, pre-approval)
- Route these users to a locked preview screen (not `/brand-hub` or `/page-hub`) showing an "under review" state referencing `entity_application_name`.
- No admin console link, no shop/page management UI, until `promote_entity_application` runs.

### 6.4 Invite acceptance flow (new)
- New route, e.g. `/invite/:token`, reads the invite via `entity_invites.token`.
- Shows entity name + team_role from the invite (already known from the token — do not ask the user to re-enter anything).
- If no session: stripped signup form — email (pre-filled, ideally locked), password, Google OAuth. **No tribe dropdown, no org-name field, no tab selection.**
- If session exists: show an Accept/Decline prompt instead of a form.
- On accept, call `accept_entity_invite(token)`.

### 6.5 Team management UI
- `/brand-hub` and `/page-hub`: add a "Team" tab — list current `entity_members`, invite form (email + team_role picker: admin/editor/viewer), pending invites (resend/revoke), remove-member action (blocked client-side *and* by RLS for `team_role='owner'` rows).
- `/gatekeeper` (tribe_admin): add tribe-referral invite form using the same `entity_invites` mechanism with `entity_type='tribe'`.
- `/executive-console` (super_admin, owner-gated): 
  - Pending applications queue — list `entity_application` rows with `entity_application_name`, Approve/Reject buttons calling `promote_entity_application`.
  - Super-admin roster panel, visible/usable only if `is_platform_owner = true` for the logged-in user — invite/remove super_admins (still inserts into `user_roles`, gated by the RLS policies in §3.8).

---

## 7. Edge cases to handle explicitly

- A user can hold a pending `entity_application` **and** be an accepted `entity_member` of a different brand/page simultaneously — this is allowed, do not block it.
- If an invited teammate already has an existing `entity_application` (e.g., they applied as their own brand before being invited elsewhere), both remain independent — do not merge or auto-cancel either.
- Rejecting an application must fully clear `entity_application` / `entity_application_name` so the person can re-apply later without stale state.
- Expired invites (`expires_at < now()`) must be treated as invalid even if `status` still reads `pending` — check both in `accept_entity_invite`.
- Deleting the last `admin`-tier member of a brand/page should still be allowed (only `owner` is protected) — don't over-extend the guardrail.

## 8. Out of scope for this task

- UI visual design / copy polish for the pending screen (separate task).
- Analytics/audit logging of role changes (flag as a future improvement, don't build now).
- Email delivery implementation for invites (assume Supabase's existing email/Auth hooks or a transactional email provider is wired up separately — just generate the token/link).

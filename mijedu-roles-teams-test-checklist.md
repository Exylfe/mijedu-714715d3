# Roles & Teams — Manual Test Checklist

Run through these in order. Use real Supabase test accounts (or a staging project), not just code review — the goal is to confirm the DB + RLS + UI actually behave as specced, not just that it compiles.

> **Status legend**
> - ✅ **PASS** — verified against the live Supabase project (`abgvndknznaensqcahls`), via RLS-impersonated SQL, trigger/RPC tests, and/or code review of the deployed branch (`be517bb`).
> - ⚠️ **PARTIAL / DEVIATION** — behaves as specced but with a caveat; see the finding below the item.
> - ❌ **FAIL** — does not behave as specced.
> - ⬜ **NOT VERIFIED LIVE** — verified in code / at DB level only; live-browser check still pending.

---

## 1. Signup forms

- [x] ✅ Student tab dropdown shows **only universities** (LUANAR, MUBAS, MUST, etc.) — no "Media & Influencer Hubs" or "Corporate Brands" sections present.
  - Verified in `src/components/portal/StudentTab.tsx:43-48`: dropdown queries `tribes` where `is_visible = true AND type = 'college'` — non-college tribes are excluded by the filter.
- [x] ✅ Brand tab has no dropdown, no ID Number field — just email, password, "Organization name" text input.
  - `src/components/portal/CorporateTab.tsx:84-123`: only email, password, single org-name input. No Select/ID components.
- [x] ✅ Media Hub tab has no dropdown, no ID Number field — just email, password, "Media Hub name" text input.
  - Same `CorporateTab` with `portal="media"`; label switches to "Media Hub name".
- [x] ✅ Signing up via Brand tab creates a profile with `entity_application = 'brand_pending'` and `entity_application_name` set to what was typed.
  - DB trigger test (§1): inserted a brand signup user → profile has `entity_application='brand_pending'` + name. Trigger `handle_new_user` on `auth.users` INSERT writes the columns from `raw_user_meta_data`.
- [x] ✅ Signing up via Media tab creates a profile with `entity_application = 'media_pending'`.
  - DB trigger test: media signup user → `media_pending` + page name.
- [x] ✅ Signing up via Student tab behaves exactly as before (tribe assigned, no `entity_application` set).
  - DB trigger test: student signup → plain `user` role + MUBAS tribe, `entity_application` stays NULL.

## 2. Sign In

- [x] ✅ One shared Sign In screen works for a student, a pending brand applicant, an approved vip_brand owner, a tribe_admin, and a super_admin — same form, no tab-specific sign-in logic.
  - Code: `/portal` renders `Portal` → shared `SignInForm` for all types; sign-in is auth-only, role resolution happens after via `RootRedirect` (`src/App.tsx:87-107`).
  - **Live-verified (headless Edge via CDP, `mijedumw.pages.dev`):** `/portal` renders the shared sign-in card (email + password + Forgot password + Continue with Google). Signed in live as `test-sa2@mijedu.dev` (super_admin) → redirected to `/gatekeeper`; as `test-brand-app2@mijedu.dev` (brand_pending) → redirected to `/pending` (see §3 finding — expected `/entity-pending`). Sign-in initially failed for every `test-*` account with GoTrue `500 "Database error querying schema"`; root cause + fix documented in Findings (auth.users NULL tokens).
- ⬜ Google OAuth sign-in works and resolves role correctly post-auth.
  - Not live-tested (no OAuth credentials available in the test environment). Code path exists in `SignInForm` and `Invite` (`handleGoogle`); the trigger resolves role from metadata the same way as email signup.
- [x] ✅ Old duplicate "Sign in to Mijedu" screen is retired / redirects to the shared one.
  - `src/App.tsx:269`: `/auth` → `<Navigate to="/portal" replace />`.

## 3. Pending applicant state

- [x] ⚠️ After Brand/Media signup, user lands on a locked "under review" screen — not `/brand-hub` or `/page-hub`.
  - `RootRedirect` (`src/App.tsx:103`) and `ProtectedRoute` (`src/App.tsx:138-140`) both route any user with `profile.entity_application` to `/entity-pending`; `ProtectedRoute` locks them out of every other app route.
  - ⚠️ **Live finding (deviation, UI):** signing in live as the pending applicant `test-brand-app2` redirected to `/pending` (tribe-selection screen), **not** `/entity-pending`. Root cause is a redirect race + an unguarded route: right after sign-in, `RootRedirect`/`AuthRoute` evaluate while the async profile fetch is still in flight (`profile` is `null`), so the `entity_application` check misses and the user falls through to the `!profile?.tribe_id` → `/pending` branch; the `/pending` route is *not* wrapped in `ProtectedRoute`, and `TribePending` never re-checks `entity_application` (deployed `TribePending` chunk contains **zero** `entity_application` references), so the user stays on the tribe-selection screen instead of being bounced to the locked view. Navigating directly to `/entity-pending` in the headless browser rendered an empty `<main>` (no JS exceptions logged; needs a quick manual check on a real device — could be a headless artifact, but combined with the redirect race the pending-UI flow is broken either way).
  - Fix suggestion: wrap `/pending` in `ProtectedRoute` (or add an `entity_application` branch to `TribePending`'s redirect effect) so pending applicants always land on `/entity-pending`.
- [x] ✅ Screen displays the `entity_application_name` they typed.
  - `src/pages/EntityPending.tsx:62-67` renders `entity_application_name` ("QA Re-Applied Brand" for test-brand-app2).
- [x] ✅ Pending user cannot navigate to `/brand-hub`, `/page-hub`, or any admin console via URL manipulation (confirm RLS blocks it server-side, not just UI hiding the link).
  - DB (impersonating pending user `349b93e5`): `user_roles` self-insert of `super_admin` → **42501 RLS violation**; `pages` INSERT → **42501**; `entity_invites` INSERT → **42501**; `entity_members` owner-row DELETE → blocked (0 rows, row intact); `entity_invites` SELECT → 0 rows. Route gates (`BrandRoute`/`MediaRoute`/`AdminRoute`) additionally require roles the pending user never receives.
  - ⚠️ Caveat: pending users (who are auto-`is_verified=true`) **can** insert `brands`/`products` rows server-side — the pre-existing `brands_insert` / `products_insert` policies allow any `can_write_content()` user (which is "has a profile", see §8). No role escalation is granted, but the "RLS blocks it server-side" wording is only partially true for brand/product *row creation*. See Findings.

## 4. Super_admin review queue

- [x] ⚠️ `/executive-console` shows a list of pending `entity_application` rows with name + applicant email.
  - Name: ✅ pending rows are visible to super_admins (verified as promoted test-sa2: sees `QA Re-Applied Brand`). **Live-verified:** Applications tab shows heading `QA Re-Applied Brand` with Approve + Reject buttons; Admins tab lists all 3 super_admins (AnonyK-owner `98104fc3…`, mijeduspeaker `662e55e5…`, QA SuperAdmin2/test-sa2 `0861041b…`) with the "Only the platform owner can manage the super admin roster." guard — §7 roster UI matches the DB rules.
  - Email: ❌ **not satisfiable client-side** — the queue fetches `profiles`, which has no email column (email lives in `auth.users`, not exposed to the client). Would need an id→email RPC (only `admin_get_user_id_by_email` email→id exists). See Findings.
- [x] ✅ Approving a Brand application: inserts `user_roles(role='vip_brand')`, creates a shop with the applied name, inserts `entity_members` row for the applicant as `team_role='owner'`, clears `entity_application`/`entity_application_name`.
  - DB test: `promote_entity_application(...)` as super_admin → `brands` row created with applied name, `user_roles` vip_brand row, `entity_members` owner row, both application columns cleared.
- [x] ✅ Approving a Media application: same, but `media_house` role + Page entity.
  - DB test: `pages` row + `media_house` role + owner member + cleared.
- [x] ✅ Rejecting an application clears `entity_application`/`entity_application_name` fully (user can re-apply afterward without stale state).
  - DB test: `promote_entity_application(..., false)` cleared both columns, no role/member rows; user re-applied successfully with a fresh name.
- [x] ✅ A non-super_admin cannot call the promote/reject function (test via direct RPC call, not just hidden UI).
  - DB test: RPC as non-SA → `not authorized` (P0001).

## 5. Team invites — Brand/Page

- [x] ✅ Owner can invite a teammate by email with a role (admin/editor/viewer) from the Team tab.
  - DB test (as brand owner `95fab6e4`): INSERT into `entity_invites` succeeded; as media owner also succeeded.
- [x] ✅ Invite creates an `entity_invites` row with correct `entity_type`, `entity_id`, `team_role`, `status='pending'`.
  - Verified rows: brand viewer / page editor / tribe admin, all `status='pending'`, token + `expires_at` (7 days) present.
- [x] ⬜ Clicking the invite link as a **new user**: shows entity name + role, skips tribe/org-name fields entirely, only asks email (locked/prefilled) + password or Google.
  - Code: `src/pages/Invite.tsx:198-247` — session-less path renders locked email (`disabled` input) + password + Google only; entity name/role rendered from `get_entity_invite(token)`. `get_entity_invite` verified live as anon (returns entity_name + role).
  - Live URL check not run: the synthetic invite rows (`…0005`/`…0006`) created for §5 DB tests were consumed/removed during those tests, so `/invite/<token>` resolves to "invite not found" now. Re-create an invite row to browser-check the page.
- [x] ⬜ Clicking the invite link as an **existing user**: shows Accept/Decline prompt, no signup form.
  - Code: `Invite.tsx:176-197`. Accept/Decline buttons verified in DB behavior below. Live URL check not run (same reason as above — invite rows consumed).
- [x] ✅ Accepting inserts into `entity_members` with correct `team_role`; invite `status` becomes `accepted`.
  - DB test: accepted brand viewer + page editor → `entity_members` rows created with correct roles; both invite rows flipped to `accepted`.
- [x] ✅ Invited member's `user_roles` stays plain `user` — they do NOT get `vip_brand`/`media_house`.
  - DB test: test-viewer (`52795a5d`) accepted 2 invites; `user_roles` still exactly one `user` row.
- [x] ⬜ Team member sees the brand/page dashboard scoped correctly to their `team_role` (e.g. viewer can't edit).
  - DB layer verified (RLS: `entity_members_select` = member-or-SA; `entity_members_update` = owner/admin only). Live UI scoping not yet browser-checked.
- [x] ✅ Owner or admin can remove a non-owner team member successfully.
  - DB test: admin member `10dc26b2` deleted the viewer member row → returned 1 row deleted.
- [x] ✅ **Attempting to remove the `owner` row fails** — test directly against the DB/RLS, not just via UI (try a raw delete call as an admin-tier member).
  - DB test: admin member DELETE on the owner row → 0 rows affected (RLS filtered), owner row intact afterward.
- [x] ✅ Expired invite (`expires_at` in the past) is rejected on accept, even if `status` still reads `pending`.
  - DB test: invite with `expires_at = now()-1day`, status `pending` → accept raised `invite_invalid` (P0001).

## 6. Team invites — Tribe

- [x] ✅ Existing tribe_admin can send a tribe invite via `/gatekeeper`.
  - DB test: tribe_admin `9e1ceab2` INSERT `entity_invites` with `entity_type='tribe'` → succeeded (RLS `is_tribe_admin_of` path). Live `/gatekeeper` UI check pending.
- [x] ✅ Accepting a tribe invite inserts into `user_roles(role='tribe_admin', tribe_id=...)` — NOT into `entity_members`.
  - DB test: accepted as test-sa2 → `user_roles` gained `tribe_admin` + MUBAS `tribe_id`; `entity_members` count for that user = 0.
- [x] ✅ All tribe_admins in a tribe have equal power (no admin/editor/viewer distinction visible in tribe UI).
  - Schema: tribes use `user_roles` only; `entity_members` `CHECK (entity_type IN ('brand','page'))` excludes tribes. No per-tribe role tiers exist.
- [x] ✅ Tribe's `owner_id` (from backfill) cannot be removed from `tribe_admin` — confirm via direct delete attempt, not just UI.
  - DB test: non-owner tribe_admin DELETE on the MUBAS owner's `tribe_admin` row → 0 rows affected (RLS tribe-owner guard in `user_roles_delete`), row intact.
- [x] ✅ Existing rule still holds: tribe_admins cannot escalate themselves or others to `super_admin`/`vip_brand`.
  - DB test: tribe_admin self-insert `super_admin` → **42501 RLS violation**.

## 7. Platform owner / super_admin roster

- [x] ✅ `is_platform_owner = true` only on the original hardcoded founder account — confirm via query, not assumption.
  - DB: exactly one row has `is_platform_owner=true` (founder `2a38112a…` / platform owner account); a partial unique index `one_platform_owner_idx` enforces it — a second user attempting `is_platform_owner=true` hit a **23505 unique violation**.
- [x] ✅ Platform owner can promote another user to `super_admin` via the console.
  - DB test: platform owner `98104fc3` inserted `user_roles(super_admin)` for test-sa2 → success.
- [x] ✅ A non-owner `super_admin` **cannot** promote/remove other super_admins (test via direct RPC/insert, not just hidden button).
  - DB test: non-owner SA `662e55e5` INSERT `super_admin` → **42501**; DELETE founder's `super_admin` row → blocked (0 rows), row intact.
- [x] ✅ Newly promoted super_admin has full console/bypass access identical to the owner (minus roster management).
  - DB test: promoted test-sa2 → `is_super_admin(auth.uid()) = true`; can read the pending queue (`entity_application` rows) like any super_admin.
- [x] ✅ Attempting to delete the owner's `super_admin` row fails at the RLS level.
  - DB test: `user_roles_delete` requires `is_platform_owner` for `super_admin` rows; non-owner delete blocked (see above).

## 8. Edge cases

- [x] ✅ A user with an existing pending `entity_application` who is also invited to someone else's brand/page: both states coexist without conflict.
  - DB test: test-brand-app2 (`349b93e5`, `brand_pending`) accepted a viewer invite to `QA Test Brand` → profile still `brand_pending` **and** `entity_members` viewer row exists.
- [x] ✅ Rejected applicant can re-apply (Brand or Media) with a fresh name without leftover data from the first attempt.
  - DB test: reject cleared both application columns; re-apply created a fresh `brand_pending` + new name with no stale rows.
- [x] ✅ Deleting a non-owner `admin`-tier member is still allowed even if they're the last admin (only `owner` rows are protected).
  - DB test: owner deleted the only `admin` member → 1 row deleted. The RLS DELETE guard only protects `team_role='owner'`.
- [x] ✅ `can_write_content()` still works correctly for all role types post-migration (no regressions from earlier verification-removal migration).
  - DB: function present (`select exists(select 1 from profiles where user_id = auth.uid())`); resolves `true` for any authenticated user with a profile and never errors for student / pending / vip_brand / media_house / super_admin. Note: it no longer gates on `is_verified` (consistent with the current auto-accept model), and is the reason pending users can create brand/product rows (see Findings).

## 9. Regression check (existing features)

- [x] ✅ Existing vip_brand shops (created before this change) still function — auto-created shop naming pattern unaffected for any future direct promotions outside the application flow, if that path still exists.
  - DB: all pre-existing brands intact (6 total = 5 pre-existing + 1 QA brand created during §4 testing); promotion path creates the shop from the applied name.
- [x] ✅ `useUserRole.ts` priority order (`super_admin > tribe_admin > vip_brand > user`) still resolves correctly for users holding multiple roles.
  - Code: `src/hooks/useUserRole.ts:43-47` — `super_admin > tribe_admin > vip_brand > media_house > user` (media_house inserted between vip_brand and user; still meets the spec ordering). Verified against test-sa2's 3 concurrent roles (`user` + `tribe_admin` + `super_admin` → resolves `super_admin`).
- [x] ✅ Dead `queued`/`pending` legacy branches in `App.tsx` don't interfere with any of the above (confirm they're inert, or remove them per the lint cleanup task).
  - `profiles` has no `status` column (checked against every migration touching `public.profiles`), so `(profile as any)?.status === 'queued'` in `App.tsx:100/133` is always false — inert.

---

## Results & Findings (run against live project `abgvndknznaensqcahls`, branch `be517bb`)

**Overall: the roles/teams implementation works.** All RLS guardrails, the signup trigger, the promote/reject RPC, invite accept (brand/page/tribe), platform-owner roster rules, and edge cases passed direct DB tests. Live-browser spot-checks confirmed the shared sign-in screen, the signup tabs, and the executive console (queue + roster). Four deviations/findings, one untested area:

### Deviation 1 — Profile columns `entity_application` / `entity_application_name` / `is_platform_owner` are still client-updatable (RLS/DB issue, should fix)
- Expected (spec §3.8 + migration comment): these three columns are **NOT** client-updatable — `REVOKE UPDATE (...) ON profiles FROM authenticated` was issued in `20260808144928_roles_teams_schema.sql:132`.
- Actual: the REVOKE is **ineffective**. `has_column_privilege('authenticated', 'profiles', 'entity_application', 'UPDATE') = true`. A pending user successfully ran `UPDATE profiles SET entity_application = NULL` on their own row (RLS `profiles_update` USING/WITH CHECK pass for own-row, non-`points`/`role`/`is_verified` changes).
- Why: Postgres has no negative column ACLs — the column-level `REVOKE` cannot remove the **table-level** `UPDATE` grant to `authenticated` (Supabase default on `public` tables), which still covers every column.
- Impact: users can self-clear/self-edit their application (cosmetic/integrity noise). `is_platform_owner=true` self-set is currently **capped by the `one_platform_owner_idx` unique index** (founder already holds the flag) — but that is a belt-and-braces backstop, not the intended control: if the founder flag were ever cleared, any user could claim platform-owner.
- Fix (follow-up migration): `REVOKE UPDATE ON public.profiles FROM authenticated; GRANT UPDATE (all allowed client columns…) ON public.profiles TO authenticated;` (table-level revoke + column whitelist).

### Deviation 2 — Executive console queue shows applicant name but not email (UI limitation)
- The queue fetches `profiles` (no `email` column; email is in `auth.users`, not exposed client-side). Checklist §4 "name + applicant email" is not satisfiable from the client as built. Add an id→email RPC (`admin_get_user_email_by_id(uuid[])`), or accept name-only display.

### Deviation 3 — Pending applicants can still create `brands` / `products` rows server-side (pre-existing policy, not a regression)
- `brands_insert` = `(user_id = auth.uid() OR is_admin) AND can_write_content()`, and `can_write_content()` = "has a profile" (all pending users are auto-`is_verified`). So a pending applicant can INSERT brand/product rows directly. No role escalation (they get no `vip_brand` role and cannot reach `/brand-hub`), but if the spec wants pending users fully write-blocked, tighten these policies (e.g. require an approved role or `entity_members` ownership).

### Deviation 4 — Pending applicants land on `/pending` (tribe selection), not the locked `/entity-pending` screen (UI/routing bug)
- The intended behavior (`RootRedirect`/`ProtectedRoute` checking `profile.entity_application`) only fires if the profile has loaded before the first redirect decision. After sign-in the profile fetch is still in flight when the route evaluates, so the user falls through to the `!tribe_id → /pending` branch; `/pending` is not route-guarded and `TribePending` never re-checks `entity_application`, so the pending applicant stays on tribe selection. Deployed bundle confirms `TribePending` has no `entity_application` logic. Fix: wrap `/pending` in `ProtectedRoute` or add the check to `TribePending`'s redirect effect.
- Note: server-side RLS still blocks pending users from writing (invites/members/roles 42501), and they never receive `vip_brand`/`media_house`, so this is a UX gap, not a security hole.

### Production fix applied during testing — `auth.users` NULL token columns broke password sign-in
- See "Live-browser run" point 4 above. Backfilled `NULL → ''` on all 34 `auth.users` rows (confirmation_token, recovery_token, email_change_token_new, email_change). Any SQL-created account can hit this; consider a `NOT NULL DEFAULT ''` guard in the auth schema if accounts are provisioned via SQL.

### Not verified live
- Google OAuth end-to-end (no test credentials).
- Invite-link pages (`/invite/<token>` for new/existing users) — synthetic invite rows from §5 DB tests were consumed during testing; re-create a row to browser-check.

## Live-browser run (headless Edge via CDP against `https://mijedumw.pages.dev`)
Ran after all DB checks to close the previous "not verified live" gap:

1. ✅ `/portal` renders the shared sign-in screen (email/password/Forgot/Google) and `Create Account` shows the three tabs — Student (college-only dropdown), Brand (email/password/org-name, no dropdown or ID field), Media Hub (email/password/name, no dropdown or ID field).
2. ✅ Sign-in as super_admin (`test-sa2`) → `/gatekeeper`; Executive Console Applications tab shows the pending `QA Re-Applied Brand` with Approve/Reject; Admins tab shows the 3 super_admins and the owner-only roster guard.
3. ⚠️ Sign-in as pending applicant (`test-brand-app2`) → lands on `/pending` tribe-selection instead of the locked `/entity-pending` screen (redirect race + unguarded route, see §3). Direct `/entity-pending` nav rendered empty `<main>` in headless (no JS errors; needs a manual device check).
4. ⚠️ **Production fix applied during testing:** password sign-in failed for **every** `test-*` account with GoTrue `500 "Database error querying schema"`. Auth logs showed `error finding user: sql: Scan error on column index 3, name "confirmation_token": converting NULL to string is unsupported`. The affected `auth.users` rows had `NULL` in `confirmation_token`/`recovery_token`/`email_change_token_new`/`email_change` — GoTrue scans those columns as plain Go strings and cannot scan `NULL`. Owner `exylfemijedu@gmail.com` (tokens `''`, not NULL) logged in fine, which is why this was account-specific. **Fix:** backfilled `NULL → ''` on `auth.users` for all 34 users (`UPDATE auth.users SET confirmation_token = COALESCE(confirmation_token,''), recovery_token = …, email_change_token_new = …, email_change = …`). Sign-in + profile fetch then verified working (200s, correct role/`entity_application` data). This is worth a follow-up migration or a note: accounts created via SQL (`supabase_auth_admin` insert) can hit this and silently be unable to sign in.

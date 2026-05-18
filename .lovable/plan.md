# Adaptive Gatekeeper & Admin Management Upgrade

Replace the legacy 5-field roster whitelist with a dynamic **format-mask** signup engine, add year-based profile theming, and ship a secure admin panel for mask CRUD + reverse ID lookup.

## 1. Database (single migration)

**New table: `college_formats`**
- `id uuid pk`, `college_id uuid` (references `tribes.id`), `format_mask text`, `created_by uuid`, `created_at`
- Unique `(college_id, format_mask)`
- RLS:
  - SELECT: authenticated (needed at signup to fetch masks for chosen tribe)
  - INSERT/UPDATE/DELETE: `is_super_admin(auth.uid())` OR (`is_admin(auth.uid())` AND admin's `profiles.tribe_id = college_id`)

**`profiles` changes**
- Add `year_of_study int` (1–4, 4 = "4+")
- Add unique partial index `(student_id_number, tribe_id) WHERE student_id_number IS NOT NULL AND status <> 'revoked'` to enforce "one active ID per college"

**RLS hardening on `profiles.student_id_number`**
- Drop the public `profiles_select_public` policy and split it: create a SECURITY DEFINER view `public.profiles_public` exposing every column EXCEPT `student_id_number`, `whatsapp_number`, `verification_code`, `student_id_url`, `push_token`. App code reads from the view for public lookups.
- Keep `profiles_select_own` so the owner sees their own ID.
- Add `profiles_select_admin_id`: admins/super admins can read full row when same tribe (tribe_admin) or any (super_admin).

**New functions**
- `validate_id_against_masks(_tribe_id uuid, _student_id text) returns boolean` — fetches masks, converts `X/x → [A-Za-z]`, `# → \d`, escapes the rest, returns true if any matches.
- `admin_lookup_student_id(_student_id text) returns table(...)` — SECURITY DEFINER; super_admin sees all, tribe_admin scoped to own `tribe_id`; returns nickname, full_name, email (joined from auth.users), year_of_study, student_id_number, tribe, status.

**Deprecate** (keep tables for now, stop using):
- `tribe_rosters`, `verify_student_roster_v2`, `enroll_student` roster-claim path. Signup no longer claims roster rows.

## 2. Signup flow rewrite

**`src/components/portal/StudentTab.tsx`**
- Fields: Email, Password, **Tribe (college) select**, **Year of Study (1/2/3/4+)**, **Student ID** (auto uppercase + trim).
- Remove: Full Name field, Program field, StudentIdCapture image upload, roster RPC calls.
- On submit:
  1. Call `validate_id_against_masks(tribe_id, id)`. On false → toast "Invalid Student ID format for this institution. Please check your formatting and try again."
  2. `supabase.auth.signUp({ email, password, options: { data: { nickname, tribe, tribe_id, year_of_study, student_id_number } } })`.
  3. On duplicate ID violation → "This Student ID is already registered to an active account."
- Update `handle_new_user()` trigger to persist `year_of_study` and `student_id_number` from `raw_user_meta_data`.

**`src/components/portal/CorporateTab.tsx`** (Brand / Media)
- Fields: Email, Password, **ID Number** (replaces code-only flow per spec). Keep corporate whitelist code consumption alongside if user wants — spec says brands/media also use Email/Password/ID, so collect ID and store on profile; skip mask validation (no college).

## 3. Year-tier profile theming

**New util `src/lib/yearTier.ts`**
```ts
export function yearTier(year?: number) {
  if (year === 1) return { label:'Freshman', ring:'ring-tier-y1', text:'text-tier-y1', grad:'from-tier-y1 to-tier-y1/60' };
  if (year === 2) return { label:'Sophomore', ring:'ring-tier-y2', ... };
  if (year === 3) return { label:'Junior',  ring:'ring-tier-y3', ... };
  return { label:'Senior',    ring:'ring-tier-y4', ... };
}
```
- Add HSL tokens to `src/index.css`: `--tier-y1` (electric blue), `--tier-y2` (midnight navy), `--tier-y3` (violet), `--tier-y4` (gold).
- Register in `tailwind.config.ts` under `colors.tier.{y1,y2,y3,y4}`.
- Apply in `MijeduIDCard`, `UserAvatar` (ring), `ProfilePage` header gradient, `PostCard` author chip.

## 4. Admin Panel — Format Mask CRUD

**New `src/components/gatekeeper/FormatMaskSection.tsx`**
- Route added under existing Gatekeeper sidebar.
- Tribe selector: super_admin sees all tribes; tribe_admin auto-locked to own.
- Table of masks with inline Add/Edit/Delete, mask preview (e.g. "XXXX#### → ABCD1234").
- Live regex preview: type a test ID, see ✓/✗ against each mask.
- Persists via `college_formats` table; RLS does the access enforcement.

## 5. Admin Panel — Reverse ID Lookup

**New `src/components/gatekeeper/StudentIdLookup.tsx`**
- Single search input (exact ID), debounced submit.
- Calls `admin_lookup_student_id(id)` RPC.
- Result card shows: Name, Email, Year (with tier badge), Tribe, Student ID, account status, "View Profile" / "Suspend" buttons.
- Empty: "No registered student matches this ID number."

Both sections added to `GatekeeperSidebar.tsx` under a new "ID Gatekeeper" group, visible only when `is_admin`.

## 6. Files

**New**
- `supabase/migrations/<ts>_format_masks_and_tiers.sql`
- `src/lib/yearTier.ts`
- `src/components/gatekeeper/FormatMaskSection.tsx`
- `src/components/gatekeeper/StudentIdLookup.tsx`

**Edited**
- `src/components/portal/StudentTab.tsx` (full rewrite of fields + submit)
- `src/components/portal/CorporateTab.tsx` (add ID field)
- `src/pages/Gatekeeper.tsx` + `GatekeeperSidebar.tsx` (register new sections)
- `src/components/MijeduIDCard.tsx`, `UserAvatar.tsx`, `ProfilePage.tsx`, `PostCard.tsx` (tier styling)
- `src/index.css`, `tailwind.config.ts` (tier tokens)
- `src/contexts/AuthContext.tsx` (expose `year_of_study` on Profile)

**Removed from signup path** (kept in repo but unused by Student flow)
- `src/components/portal/StudentIdCapture.tsx` import in StudentTab
- Calls to `verify_student_roster_v2` / `enroll_student` from StudentTab

## 7. Open questions
1. Should the old `tribe_rosters` + `RosterUploader` UI be **removed entirely**, or kept as a deprecated/archived tab in Gatekeeper?
2. For Brand/Media signup, do you want to **keep** the corporate whitelist code flow alongside the new ID field, or fully replace it with Email+Password+ID only?
3. "Year 4+" — store as integer `4` and display "4+", or add a separate `is_alumni` flag?

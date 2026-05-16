## Goal
Add a new `/portal` onboarding experience on top of the existing Supabase auth, without breaking `/auth`, Gatekeeper, or TribeAdminHub. Three tabs: Student, Brand, Media Hub. Students log in by nickname; corporates log in by email + one-time 6-char code on first signup. Tribe Admins get a roster uploader that powers the student whitelist check.

## 1. Database (one migration)

New tables (RLS on, all in `public`):

- `tribe_rosters` — master student whitelist
  - `tribe_id uuid`, `faculty text`, `program text`, `academic_year text`, `student_id_number text`, `full_name text`, `uploaded_by uuid`, `created_at`
  - unique `(tribe_id, lower(student_id_number))`
  - RLS: select/insert/delete only by `is_admin(auth.uid())` AND (super_admin OR same-tribe admin). No public read.
- `corporate_whitelist` — bulk-uploaded corporate codes
  - `email citext`, `code char(6)`, `company_name text`, `portal text check in ('brand','media')`, `is_used bool default false`, `used_by uuid`, `used_at`, `uploaded_by uuid`, `created_at`
  - unique `(lower(email), code)`
  - RLS: insert/select/delete only by super_admin; authenticated users may run the `consume_corporate_code` RPC (below) — no direct select.
- Extend `profiles`: add `student_id_number text`, `full_name text`, `faculty text`, `program text`, `academic_year text`, `portal_type text check in ('student','brand','media') default 'student'`, `student_id_card_url text`.
- Extend `tribes`: nothing new (already has name/type).

New SECURITY DEFINER functions:

- `verify_student_roster(_tribe_id uuid, _faculty text, _program text, _year text, _student_id text, _full_name text) returns boolean` — case-insensitive trimmed match across all 5 fields.
- `consume_corporate_code(_email text, _code text) returns jsonb` — atomically marks a whitelist row used by `auth.uid()`, returns `{ok, company_name, portal}` or `{ok:false, reason}`.
- `nickname_to_email(_nickname text) returns text` — returns the auth email for a profile whose `nickname = _nickname` (case-insensitive). SECURITY DEFINER, returns null if not found.
- Add unique case-insensitive index on `profiles(lower(nickname))`.

Storage: new private bucket `student-ids` with RLS — users can insert/select only files under `auth.uid()/…`; admins (`is_admin`) can select all.

## 2. New route: `/portal`

Public route added to `App.tsx`, mounted alongside `/auth`. Mobile-first, max-w-md, Sora font, purple/pink gradient — matches existing Auth branding. Large Mijedu logo, then a segmented control: 🎓 Student · 🏢 Brand · 📻 Media Hub. Each tab toggles Sign In / Sign Up.

### Student tab
- **Sign In**: Nickname + Password.
  1. Client calls a tiny edge function `nickname-login` with `{nickname, password}`.
  2. Function uses `nickname_to_email` (service role) → email, then `signInWithPassword` server-side, returns the session JSON.
  3. Client calls `supabase.auth.setSession(...)` with the returned tokens.
- **Sign Up**: Tribe (dropdown, realtime-subscribed to `tribes` where `is_visible=true`), Faculty, Program, Year, Student ID, Full Name, Nickname, Email (required for recovery), Password, Student ID photo (camera input `<input type="file" accept="image/*" capture="environment">`).
  1. Pre-check uniqueness of nickname.
  2. Call `verify_student_roster` RPC → must return true; otherwise show "We couldn't match you to your tribe's roster" and abort.
  3. `supabase.auth.signUp({ email, password, options: { data: { nickname, tribe, tribe_type:'college' }}})`.
  4. After signup, upload photo to `student-ids/{user_id}/id-card.jpg`.
  5. Update `profiles` with the 5 verified fields, `student_id_card_url`, `portal_type='student'`, and `is_verified=true` (whitelist hit ⇒ auto-verified). Existing `handle_new_user` trigger already inserts profile + role.

### Brand & Media tabs (shared component, `portal` prop)
- **Sign Up** (first time): Corporate Email, Password, Company Name, 6-char code.
  1. `supabase.auth.signUp({ email, password, options:{ data:{ company_name, portal_type }}})`.
  2. Call `consume_corporate_code(email, code)` RPC; if `ok:false`, delete the auth user (edge function `revoke-signup`) and show error.
  3. On success, update profile: `brand_name=company_name`, `portal_type='brand'|'media'`, `is_verified=true`. Insert `user_roles` row with `vip_brand`.
  4. Optionally insert into `brands` table for the Brand portal.
- **Sign In**: Email + Password only (standard `signInWithPassword`); no code re-entry — enforced because their `corporate_whitelist.is_used=true` and their profile already has `portal_type` set.

## 3. Super Admin additions (Gatekeeper)

- New Gatekeeper section **Corporate Whitelist** (`src/components/gatekeeper/CorporateWhitelistSection.tsx`):
  - Upload CSV/XLSX with columns `email,code,company_name,portal` (xlsx parsed with `xlsx` lib already-eligible to add).
  - Table of rows with used/unused state, delete action.
- **Tribe Creator** already exists in `TribeGrid`; the Student tab dropdown subscribes to `tribes` via realtime so newly created tribes appear instantly.
- **Provision Tribe Admin**: already exists via `CreateAccountModal` / `MakeAdminModal`; no change.

## 4. Tribe Admin Dashboard additions

In `src/pages/TribeAdminHub.tsx`, add **Roster Uploader** card:
- Inputs: Faculty, Program, Academic Year.
- Drop zone for `.csv` / `.xlsx`. Parse in browser with `xlsx` (`SheetJS`). Expect columns `student_id_number, full_name` (extras ignored).
- "Publish to Tribe Gate" button: stamps each row with the admin's `tribe_id` + the 3 typed fields, then bulk `insert` into `tribe_rosters` (chunked 500/batch, `onConflict: 'tribe_id,student_id_number'` ignored).
- Toast: imported X, skipped Y duplicates.
- Sub-table below: recent uploads filtered by admin's tribe.

## 5. Edge functions

- `nickname-login` — input `{nickname,password}`, returns `{access_token, refresh_token, user}` or 401. Uses service role for the email lookup, then a normal signInWithPassword call.
- `revoke-signup` — input `{user_id}`, deletes an auth user when corporate code validation fails post-signup. Service role.

Both: CORS headers, Zod validation, `verify_jwt = false` (nickname-login) / `verify_jwt = true` (revoke-signup callable only by the user themselves for their own id).

## 6. Routing & integration

- Add `<Route path="/portal" element={<Portal/>} />` in `App.tsx`.
- Link from existing `/auth` "Use the new MIJEDU portal" and from `Index.tsx` hero "Sign in".
- After successful auth in `/portal`, redirect by `portal_type`:
  - student → `/feed`
  - brand → `/brand-hub`
  - media → `/feed` (until a media dashboard exists; flagged as TODO).

## 7. Files

**New**
- `src/pages/Portal.tsx`
- `src/components/portal/StudentTab.tsx`
- `src/components/portal/CorporateTab.tsx` (used by Brand + Media)
- `src/components/portal/PortalTabs.tsx`
- `src/components/portal/StudentIdCapture.tsx`
- `src/components/gatekeeper/CorporateWhitelistSection.tsx`
- `src/components/tribe-admin/RosterUploader.tsx`
- `supabase/functions/nickname-login/index.ts`
- `supabase/functions/revoke-signup/index.ts`
- `supabase/migrations/<ts>_portal_onboarding.sql`

**Edited**
- `src/App.tsx` (+ `/portal` route)
- `src/pages/TribeAdminHub.tsx` (mount RosterUploader)
- `src/pages/Gatekeeper.tsx` + `GatekeeperSidebar.tsx` (mount Corporate Whitelist)
- `src/pages/Auth.tsx` (small banner linking to `/portal`)
- `package.json` (+ `xlsx`)

## 8. Out of scope
- Replacing the existing `/auth` page.
- Building a full Media Hub dashboard (post-login redirect noted as TODO).
- Email confirmation flow changes (assumes Supabase email confirmations remain as currently configured).

## 9. Risks / open items
- `signInWithPassword` inside an edge function: confirmed supported by `@supabase/supabase-js@2` server-side. If it ever changes, fall back to GoTrew admin API + custom JWT mint.
- CSV/XLSX rosters can be large — parsing is client-side and inserts are chunked; 10k+ rows may need a future server-side ingest.
- Auto-verifying corporate accounts after code consumption is intentional; super admin can still revoke via Gatekeeper.

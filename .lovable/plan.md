## 1. Global Menu Polish — Two-Line Wrapping

Apply a shared text-wrap rule wherever long college/tribe names crowd siblings (Index tribe directory, Gatekeeper sidebar, TribeGrid, MembersSection cards, Settings/Portal tabs, BrandHub headers).

- Add utility class `.menu-label` in `index.css`: `whitespace-normal break-words line-clamp-2 leading-tight`.
- For grid-style menus, switch to `grid grid-cols-2 gap-3 p-4` with cards:
`bg-card rounded-xl border border-border shadow-sm p-4 flex flex-col items-center justify-center text-center active:scale-95 transition-transform min-h-[96px]`.
- Icons centered above labels, using design tokens (no hardcoded `#2196F3` — map to `--accent-info` token added in `index.css`).
- Touch targets ≥ 44px; preserve existing semantic tokens (no raw `bg-white` / `text-gray-800`).

**Files:** `src/index.css`, `tailwind.config.ts`, `src/pages/Index.tsx`, `src/components/TribeCard.tsx`, `src/components/gatekeeper/GatekeeperSidebar.tsx`, `src/components/gatekeeper/TribeGrid.tsx`, `src/components/gatekeeper/MemberCard.tsx`, `src/pages/Settings.tsx`, `src/pages/Portal.tsx`, `src/components/portal/PortalTabs.tsx`.

## 2. Gatekeeper Signup — Add Brand Email-Domain Rule

Keep the existing student ID Format Mask flow untouched. Add optional **required email domain** for brands.

**Migration:**

- `brands.required_email_domain text NULL` (e.g. `mijedu.com`, stored without `@`).
- Trigger `enforce_brand_email_domain()` on `auth.users`-linked signup metadata: when signup metadata carries `brand_id`, verify `email` ends with `@<required_email_domain>`; else raise.
  - Implemented inside `handle_new_user` (extend existing function) to keep one trigger.

**UI:**

- `CreateBrandModal.tsx` + `BrandSettings.tsx`: add "Require email domain" toggle + text field (`@example.com` preview).
- `CorporateTab.tsx`: drop the brand-code requirement. Keep email + password + optional brand selector; on submit, surface domain-mismatch error from RPC: *"This brand requires an @*&nbsp; *email address."*
- Remove `consume_corporate_code` from the signup happy path (kept in DB for backward compat, no longer called).

## 3. Super Admin Console — User Management + Delete

New page `src/pages/SuperAdminConsole.tsx` mounted at `/super-admin` behind `RequireRole('super_admin')`.

- Cursor-paginated table (15/page, reuse `useCursorPagination`): Name, Institution (tribe), Email, Joined Date, Role, Actions.
- Search by nickname/email/student ID (debounced).
- **Delete Account**: red button → AlertDialog double-confirm (typed "DELETE" or two-step) → calls new Edge Function `admin-delete-user`.
  - Function verifies caller is `super_admin` via JWT, then `supabaseAdmin.auth.admin.deleteUser(target_id)`. `profiles` row cascades via existing FK behavior; explicit cleanup for `user_roles`, `posts` ownership, etc. inside function.
  - Logs to `admin_action_logs`.
- Link added to `GatekeeperSidebar` (super_admin-only) — colocated rather than a separate dashboard.

**Files:** new `supabase/functions/admin-delete-user/index.ts`, new `src/pages/SuperAdminConsole.tsx`, edit `src/App.tsx`, `src/components/gatekeeper/GatekeeperSidebar.tsx`.

## 4. 1-on-1 Secure Support Chat

**Migration:**

- Add `receiver_id uuid` to `support_messages` (nullable for backfill; set on insert going forward).
- New RLS: `auth.uid() = sender_id OR auth.uid() = receiver_id OR is_admin(auth.uid())` for SELECT; INSERT requires `sender_id = auth.uid()` and (`receiver_id` is admin OR sender is admin).
- Index on `(thread_id, created_at)`.

**UI (`src/pages/SupportChat.tsx`):**

- Header banner: `🔒 Secure Channel: Private conversation with MIJEDU Support` (sticky, brand-orange tinted).
- Bubbles: student → right, `bg-[hsl(var(--brand-orange))] text-white rounded-2xl rounded-br-sm`; admin → left, `bg-muted text-foreground rounded-2xl rounded-bl-sm`.
- Realtime: existing channel pattern (`support-thread-<id>-<ts>`) — verify unique timestamped name per memory rule.
- When student opens chat, `receiver_id` = assigned admin (or null until claimed). Admin reply sets `receiver_id` = student.

## 5. QA Pass

- Run `tsc`/build via harness, lint sidebar of gatekeeper, verify Index renders, exercise signup happy path on preview at 360×610.
- Confirm RLS via `supabase--linter` after migration.
- Add `brand-orange` HSL token (`14 100% 57%` ≈ #FF5722) and `accent-info` (`207 89% 54%` ≈ #2196F3) to `index.css` + tailwind config so the spec colors are themable.

## Open items before implementation

- **Account deletion cascade:** OK to add `ON DELETE CASCADE` to `profiles.user_id`, `user_roles.user_id`, `posts.user_id`, `notifications.user_id` (currently no FKs to `auth.users`)? Without cascade the edge function must manually purge rows — slower but safer. **Default plan: manual purge inside the edge function**, no FK changes.
- **Brand domain enforcement timing:** enforced at signup only (cannot retroactively block existing accounts). Confirm.

6 . - make sure the web app we download from the browser can rotate when we rotate screen 

7.- change the tribe drop down for college tribe drop-down only colleges should appear, and for brand only brands available should appear  same with media hub only created media hubs 
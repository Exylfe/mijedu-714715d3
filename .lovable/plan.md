## Goals

1. One-way **Support Chat** so any student can message the admin team (and only the admin team).
2. Redesign **Gatekeeper** for desktop (>1024px) into an elegant, full-width admin console while keeping the existing mobile layout intact with proper safe-area padding.
3. Replace any leftover default Capacitor logo/branding with the Mijedu logo (`src/assets/mijedu-logo.png`).
4. Preserve every existing Supabase connection, realtime feed, and RLS-secured query.

---

## 1. Support Chat (User ↔ Admin only)

### Database (new migration in `supabase/migrations/`)

New table `support_threads`:
- `id uuid pk`, `user_id uuid not null` (the student), `subject text`, `status text default 'open'` (open/closed), `last_message_at timestamptz`, `created_at timestamptz`.

New table `support_messages`:
- `id uuid pk`, `thread_id uuid not null`, `sender_id uuid not null`, `sender_role text` ('user' | 'admin'), `content text`, `created_at timestamptz`, `is_read boolean default false`.

Both tables added to `supabase_realtime` publication with `REPLICA IDENTITY FULL`.

RLS policies:
- `support_threads` SELECT: `user_id = auth.uid() OR is_admin(auth.uid())`.
- `support_threads` INSERT: `user_id = auth.uid()`.
- `support_threads` UPDATE: owner or admin (for closing).
- `support_messages` SELECT: thread owner or admin (subquery on `support_threads`).
- `support_messages` INSERT: sender = `auth.uid()`, AND (sender is the thread owner) OR `is_admin(auth.uid())`. This enforces the one-way discovery rule — students can only post into their own thread, never into another user's thread.
- No DELETE.

Result: students can never query or message anyone except admins; admins see all incoming threads.

### Frontend

- `src/pages/SupportChat.tsx` — student view.
  - Single conversation with "Mijedu Support" (auto-creates a thread on first send).
  - No user search, no recipient picker — recipient is hardcoded as "Admin/Support".
  - Realtime subscription on `support_messages` filtered by `thread_id`.
  - Mobile-first layout, safe-area padding top/bottom.
- `src/components/gatekeeper/SupportInboxSection.tsx` — admin inbox.
  - Two-pane view (thread list + message panel) on desktop, single-pane stack on mobile.
  - Realtime: subscribe to all new `support_messages` (admin can see all threads).
  - Unread badge surfaced in `GatekeeperSidebar`.
- New section id `support-inbox` added to `GatekeeperSidebar` (visible to all admins, not just super_admin) with `MessageCircle` icon.
- Entry point for students: add a "Contact Support" item in `Settings` page, plus an optional floating button in `MobileAppShell` profile menu, both routing to `/support`.
- New route `/support` in `src/App.tsx` (wrapped in `ProtectedRoute`).

---

## 2. Gatekeeper Desktop Redesign

Goal: at `lg:` (≥1024px) the dashboard becomes a true desktop console; below that the current mobile UI is unchanged.

### Changes in `src/pages/Gatekeeper.tsx`

- Wrap content in a responsive shell:
  - `lg:flex lg:min-h-screen` with a permanent left sidebar (`lg:w-64 lg:sticky lg:top-0 lg:h-screen`) and a main content area (`lg:flex-1 lg:max-w-none`).
  - Mobile keeps the existing `Menu` button + slide-over sidebar (no behavior change <1024px).
- Header:
  - Mobile: keeps current sticky bar with `padding-top: env(safe-area-inset-top, 0px)` (already present — verified, will reinforce).
  - Desktop: replace the top burger header with a slimmer top bar inside the main pane showing breadcrumbs + admin badge + quick actions ("Create User", notifications).
- Main content: switch from `px-4 py-4` to `lg:px-8 lg:py-6 lg:max-w-[1400px] lg:mx-auto` so widescreen layouts breathe.
- Sections themselves get desktop variants via Tailwind responsive classes only (no separate components):
  - `OverviewSection`: stat cards become `lg:grid-cols-4`, charts span 2 columns.
  - `MembersSection`: table-style rows on `lg:`, card stack on mobile.
  - `SupportInboxSection`: split pane on `lg:grid-cols-[320px_1fr]`.

### `GatekeeperSidebar.tsx`

- Add a `variant="permanent"` mode (rendered always-on for `lg:` via parent). Existing slide-over animation remains for mobile.
- No backdrop or close button in permanent mode; sticks to the left, full-height, glass background.

### Mobile safe-area reinforcement

- Confirm `paddingTop: env(safe-area-inset-top, 0px)` on the sticky header (already present).
- Add `pb-[env(safe-area-inset-bottom)]` to the main scroll container so the bottom nav doesn't clip content on notched devices.
- Verify `body { overscroll-behavior: none }` (already set in `src/index.css` per memory).

---

## 3. Branding cleanup

- `AdaptiveLogo` already serves `mijedu-logo.png` and is used in Gatekeeper. Audit `index.html`, `public/manifest.json`, `public/`, and any `<img>` referencing `vite.svg`, `capacitor`, or default favicons; replace with the Mijedu logo asset.
- Replace `public/placeholder.svg` references in splash/loading components with `mijedu-logo.png` where the default Capacitor splash might still leak through.
- Capacitor `capacitor.config.ts` already uses `appName: 'Mijedu'`; no native icon files exist in repo (`android/` not committed) so nothing to rename there — leave a note in the response telling the user to replace `android/app/src/main/res/mipmap-*` icons with the Mijedu logo when they next run `npx cap sync` locally.

---

## 4. Stability & data preservation

- No existing tables, columns, RLS policies, realtime channels, or queries are modified. Only additive migrations.
- Existing realtime subscriptions (posts, comments, reactions, notifications, messages) are untouched.
- All new realtime subscriptions use unique timestamped channel names per the project memory rule.
- Single codebase: every layout change is responsive Tailwind only — no platform-specific forks. Capacitor build remains identical.

---

## Files to be created / edited

**Created**
- `supabase/migrations/<ts>_support_chat.sql`
- `src/pages/SupportChat.tsx`
- `src/components/gatekeeper/SupportInboxSection.tsx`
- `src/hooks/useSupportThreads.ts` (shared data hook)

**Edited**
- `src/App.tsx` — add `/support` route.
- `src/pages/Gatekeeper.tsx` — desktop layout, register `support-inbox` section.
- `src/components/gatekeeper/GatekeeperSidebar.tsx` — permanent desktop variant + Support entry + unread badge.
- `src/components/settings/ProfileSection.tsx` or `src/pages/Settings.tsx` — add "Contact Support" link.
- `index.html`, `public/manifest.json` — confirm Mijedu logo/icons; remove any Capacitor/Vite defaults.
- `src/index.css` — add `pb-safe` utility if missing.

---

## Out of scope (called out for awareness, not done in this task)

The security panel currently shows several pre-existing findings (tribe_admin role escalation via `user_roles` RLS, points self-edit, public `course-documents` bucket, realtime room subscription, profiles sensitive columns, etc.). These are unrelated to the requested chat/desktop work and would each require their own focused migration. Happy to tackle them in a follow-up — say the word.

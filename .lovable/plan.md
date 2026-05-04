# Plan: Direct Admin Messaging + CI/Deploy Fixes

## 1. User → Specific Admin Chat (from Profile Card)

**Flow**: User taps any admin's avatar → Profile Card opens → new "Message Admin" button (only shown when that profile has an admin role) → opens `/support/:adminId` → existing-or-new thread scoped to that admin → user can type and attach documents → admin sees thread in Gatekeeper Inbox → admin reply triggers a notification on the user's bell.

### Schema changes (additive migration)
- `support_threads`: add `admin_id uuid` (nullable for legacy threads), `unread_for_user boolean default false`, `unread_for_admin boolean default false`.
- `support_messages`: add `attachments jsonb default '[]'` (array of `{name, url, size, mime}`).
- New storage bucket `support-attachments` (private). RLS policies: only the thread's user and admins can read/write objects under `<thread_id>/...`.
- Update `bump_support_thread_activity` trigger to also set `unread_for_admin=true` when `sender_role='user'` and `unread_for_user=true` when `sender_role='admin'`.
- Insert a notification row for the recipient on each new message (uses existing `notifications` table pattern).
- RLS: tighten `support_threads_select` so a user sees only threads where `user_id = auth.uid()` and admins see all; admin-targeted threads still work via existing `is_admin()` check.

### Frontend changes
- `ProfileCardOverlay.tsx`: when fetched `role` is `super_admin` or `tribe_admin`, show a primary "Message Admin" button → `navigate('/support/' + userId)`.
- `SupportChat.tsx` (rework):
  - Route: `/support` (general Mijedu Support) and `/support/:adminId` (targeted).
  - On mount, find or create a thread with matching `admin_id`.
  - Add a paperclip button → file input (pdf/images/docs, ≤10MB, client-side type+size validation with toast errors) → upload to `support-attachments/<thread_id>/<uuid>-<filename>` → insert message with `attachments` array.
  - Render attachments as download chips inside message bubble; signed URLs fetched on demand.
  - Mark `unread_for_user=false` on thread open.
- `SupportInboxSection.tsx`: show unread dot per thread (using `unread_for_admin`), display attachments in message bubbles, mark `unread_for_admin=false` when admin opens a thread.
- `NotificationBell` / notifications query: include `support_message` notification type linking to `/support/:adminId`.

## 2. Fix Android APK Build (GitHub Actions)

**Root cause** (from screenshot): `.github/workflows/android_build.yml` runs `npx cap sync android` without first running `npx cap add android`, so it fails with *"android platform has not been added yet"*. There are two workflows running; the working one (`android.yml`) handles `cap add android` correctly.

### Fix
- Delete `.github/workflows/android_build.yml` (the broken duplicate).
- Keep `.github/workflows/android.yml` as the single source of truth.
- Add a `.gitignore` safeguard so `android/` builds remain reproducible (no committed native folder needed because workflow runs `cap add` each time).
- Confirm `capacitor.config.ts` no longer has a remote `server.url` (already clean) so the APK loads bundled `dist/`.

## 3. Fix Vercel Deployment

Likely causes to inspect and fix:
- `vercel.json` is correct for SPA routing — keep.
- Vercel build will fail if `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` env vars aren't set in the Vercel project (the `.env` file is gitignored). **Action**: hardcoded values already exist in `src/integrations/supabase/client.ts`, so the build itself does not need them. The real failure is usually one of:
  1. TypeScript build errors from recent migrations (e.g. new `attachments` / `admin_id` not yet in generated `types.ts`) — we will use safe `as any` casts on inserts until types regenerate.
  2. `bun.lock` vs `package-lock.json` mismatch — ensure `package.json` `engines` aren't blocking and Vercel uses default Node 20.
- Add a `.vercelignore` to skip `android/`, `.github/`, `supabase/` to speed up & avoid extraneous file errors.
- Add a top-level `vercel-build` script alias in `package.json` if missing.

The user should also set `VITE_APP_URL=https://mijedu.vercel.app` in Vercel project env (already in memory).

## 4. Logo / Branding Polish
- Verify `public/manifest.json`, `index.html` favicon, and Capacitor `resources/` reference the Mijedu logo (no Capacitor default left).
- Add a note in README that user must re-run `npx cap sync` locally if they want updated icons in their local APK build (CI does this automatically).

## Files

**New**
- `supabase/migrations/<ts>_support_chat_targeted_attachments.sql`
- `.vercelignore`

**Edited**
- `src/components/ProfileCardOverlay.tsx` — add Message Admin button
- `src/pages/SupportChat.tsx` — admin targeting + attachments + read receipts
- `src/components/gatekeeper/SupportInboxSection.tsx` — unread dots + attachments
- `src/App.tsx` — add `/support/:adminId` route
- `src/components/NotificationBell.tsx` (or notifications hook) — handle support notification type
- Delete `.github/workflows/android_build.yml`
- `public/manifest.json`, `index.html` — branding sweep
- `package.json` — ensure clean Vercel build script

## Out of scope
- iOS Capacitor build
- Migrating existing legacy threads (they continue working via nullable `admin_id`)

Approve to implement.
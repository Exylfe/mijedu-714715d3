## Problems

**1. "Profile not found" everywhere (handshake broken)**
The security hardening migration `20260502043401_…sql` ran:
```
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (id, user_id, nickname, avatar_url, ...) ON public.profiles TO authenticated, anon;
```
This is a **column-level grant** that omits `whatsapp_number`, `verification_code`, `student_id_url`, `push_token`. The app (`AuthContext.fetchProfile`, `ProfileCardOverlay`, settings, etc.) calls `.select('*')`, which PostgREST rejects with `permission denied for table profiles` → every profile read returns null → "Profile not found", missing avatar, etc. RLS itself is fine; only the GRANT is wrong.

**2. Vercel build fails: cannot load `src/integrations/supabase/client.ts`**
The file exists in this Lovable workspace and is not in `.gitignore` / `.vercelignore`. The Vercel build clones from GitHub, so this means the file wasn't pushed in the last commit (it pre-dates the export, or a sync step was skipped). Vite/Rollup can't resolve the import from `SocietyFeed.tsx`.

## Plan

### A. Fix profile handshake (new migration)
Restore full table read while keeping anon locked down and sensitive columns hidden from other users via a secured pattern:
- `GRANT SELECT ON public.profiles TO authenticated;` (re-enable `select('*')` for the owner and admins)
- Keep `REVOKE SELECT ... FROM anon;` so unauthenticated clients see nothing.
- Keep existing RLS policies (`profiles_select_own`, `profiles_select_public`).
- Add a `nullify_sensitive_profile_fields` rewrite via an `instead-of-trigger`-free approach: replace the public `profiles_public` view (used by other-user lookups) and update `ProfileCardOverlay` / member listings to query `profiles_public` (no PII) instead of `profiles`. Owner-only flows (`AuthContext`, `Settings`) keep using `profiles` directly.
- Add a regression note to `mem://security/profile-access` so this doesn't repeat.

### B. Fix Vercel build
- Verify `src/integrations/supabase/client.ts` is committed (it currently exists in the workspace).
- Add a guard import test: a tiny `src/integrations/supabase/index.ts` re-export (`export * from './client'`) so any path resolution issue surfaces clearly.
- Add `vercel.json` `installCommand` to `npm install --legacy-peer-deps` (already set via `NPM_FLAGS`) — confirm.
- Document the required Vercel env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_APP_URL=https://mijedu.vercel.app`) in `README.md`.
- Instruct user to **re-export to GitHub** (or pull latest) so the client file lands in the Vercel-built commit; this is the actual root cause, the rest is hardening.

### C. Verify
- After migration runs, log in and confirm `AuthContext` populates `profile` (avatar, nickname show in Settings/Profile).
- Open another user's profile card → no longer "Profile not found".
- Confirm previously implemented features (admin chat, attachments, Mijedu branding, support inbox) remain untouched — no files from the last week are removed; only additive changes.

### Files
- **New**: `supabase/migrations/<ts>_restore_profile_select_grants.sql`
- **Edit**: `src/components/ProfileCardOverlay.tsx`, `src/components/gatekeeper/MemberCard.tsx` (and similar listing components) → use `profiles_public` view for non-owner reads
- **Edit**: `README.md` (Vercel env var section)
- **New**: `src/integrations/supabase/index.ts` (re-export shim)
- **Memory**: update `mem://security/profile-access`

No files from prior days will be deleted; the support chat, attachments bucket, branding, and Capacitor config all remain intact.
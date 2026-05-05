Restore the Vercel build to the last known-good Supabase import setup and harden path resolution so the deployment no longer depends on a brittle exact-file alias.

What I found
- The missing `baseUrl` is not the differentiator. Your last successful Vercel build also worked without `baseUrl` in `tsconfig.json`.
- I compared the current code with the uploaded “last successful build” docx. The key regression is in `SocietyFeed.tsx`:
  - Last successful build: `import { supabase } from '@/integrations/supabase/client'`
  - Current failing build: `import { supabase } from '@/integrations/supabase/client.ts'`
- `Gatekeeper.tsx` currently imports `@/integrations/supabase/client` with correct casing, and its page/component import names match the filesystem casing I inspected. I did not find a Gatekeeper case-mismatch.
- `vite.config.ts` now contains an extra exact alias:
  - `"@/integrations/supabase/client": path.resolve(__dirname, "./src/integrations/supabase/client.ts")`
  This was not present in the last successful build and adds unnecessary fragility.
- The deployed ENOENT still suggests one more risk: Vercel may be building a GitHub commit that does not actually contain the current `client.ts`. So the safest fix is both code normalization and verification that the file is present in the synced repo.

Implementation plan
1. Normalize Supabase imports to the stable working pattern
- Change `src/pages/SocietyFeed.tsx` from `@/integrations/supabase/client.ts` to `@/integrations/supabase/client`.
- Audit for any other explicit `.ts` imports in app source and normalize them.

2. Remove the fragile exact-file Vite alias regression
- Edit `vite.config.ts` so `resolve.alias` only keeps the normal `@ -> ./src` mapping.
- Remove the special-case alias for `@/integrations/supabase/client` because the project already resolves correctly through `@`.

3. Add conservative TypeScript resolver hardening
- Add `baseUrl: "."` to `tsconfig.json` and `tsconfig.app.json`.
- Keep the existing `paths` mapping intact.
- This is not the root cause, but it makes editor/build resolution more explicit and reduces environment differences.

4. Re-verify the pages mentioned in the error logs
- Recheck `src/pages/Gatekeeper.tsx` and `src/pages/SocietyFeed.tsx` for exact-case import paths against actual filenames.
- Confirm no remaining mixed import styles for the Supabase client.

5. Preserve the working backend handshake and recent features
- Do not touch the profile/Supabase read fixes.
- Do not remove support chat, attachments, branding, Capacitor, or Gatekeeper work.
- Keep changes isolated to path resolution and import stability.

Technical details
- Files to edit:
  - `src/pages/SocietyFeed.tsx`
  - `vite.config.ts`
  - `tsconfig.json`
  - `tsconfig.app.json`
- Files to verify but likely not change:
  - `src/pages/Gatekeeper.tsx`
  - `src/integrations/supabase/client.ts`
  - `src/integrations/supabase/index.ts`

Expected outcome
- Local and Vercel builds resolve the Supabase client consistently.
- `Gatekeeper.tsx` and `SocietyFeed.tsx` stop tripping the ENOENT path resolution failure.
- The project returns to the same import strategy used by the last successful Vercel build, with a small amount of extra resolver hardening.

After implementation I will also verify that the synced repository version includes `src/integrations/supabase/client.ts`, because if GitHub/Vercel is building an older or incomplete commit, that would explain the ENOENT even when workspace code is correct.
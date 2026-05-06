## Root cause

I checked the two files you named against commit `8d734a4`:

- `src/integrations/supabase/client.ts` — already identical to that commit. No revert needed.
- `src/pages/Settings.tsx` — already identical to that commit (it already imports from `@/integrations/supabase/client`).

So reverting just those two files will not fix the Vercel build. The real problem is the mass edit done in the last two turns across ~80 other files. Today the project has **three different import styles** for the Supabase client:

1. `@/integrations/supabase/client`  ← the working style in commit `8d734a4`
2. `@/integrations/supabase/client.ts` ← still present in `src/integrations/supabase/client.ts`'s own header comment (and imports were sweep-edited to this earlier, then partially reverted)
3. `@/integrations/supabase` (bare folder) ← introduced in the last attempt, but `src/integrations/supabase/index.ts` does **not exist** in the repo. Any file using this import will fail with exactly the `ENOENT … client.ts` style error Vercel is reporting.

That third style is what's breaking the Vercel build.

## Fix

Restore the convention used in commit `8d734a4` — the last green build — across the entire `src/` tree.

1. **Sweep all `src/**/*.{ts,tsx}**` and rewrite any of these forms:
  - `from '@/integrations/supabase'`
  - `from '@/integrations/supabase/client.ts'`
   to the single canonical form:
  - `from '@/integrations/supabase/client'`
2. **Update the comment** at the top of `src/integrations/supabase/client.ts` to match (`// import { supabase } from "@/integrations/supabase/client";`).
3. **Leave `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json**` as-is — they already match the working commit (simple `@ → ./src` alias, `baseUrl: "."`).
4. **Verify** with `rg` that exactly one import style remains, then trust the standard build.

No feature code, auth logic, AuthContext, or backend behavior is touched — purely an import-path normalization. Profiles/handshake are unaffected (they were already working per your last message: "The database handshake is successful").

## Files affected

~80 files under `src/components`, `src/pages`, `src/hooks`, `src/contexts`, `src/utils` — all `.ts`/`.tsx` files that currently import the Supabase client. The change in each file is a one-line import path edit.

## Expected outcome

- Vercel `npm run build` succeeds — no more `ENOENT … client.ts`.
- Local dev preview unchanged.
- All earlier feature work from the last several days preserved.
- And review anything else which is used in the vercel build 
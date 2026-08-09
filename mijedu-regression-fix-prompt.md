# Task: Fix production regressions found after lint cleanup

## 🔴 Priority 1 — "useCallback is not defined" crash (URGENT)

**Symptom:** Full-screen "Something went wrong" error boundary fires on multiple pages, including BrandHub, Executive Console, and Post Management. Console/error log shows `useCallback is not defined`.

**Root cause:** This is a regression from commit `d019059` ("fix(hooks): satisfy exhaustive-deps across components and pages"). During that sweep, functions were wrapped in `useCallback(...)` in many files, but at least some files never got `useCallback` added to their `import { ... } from "react"` statement at the top of the file — so the wrapped function references an undefined identifier at runtime. This would NOT be caught by `tsc --noEmit` or a successful build if the import elsewhere in the bundle masked it, or if it only manifests at runtime under specific code paths (e.g. React dev-mode vs prod, or lazy-loaded chunks) — do not assume "build passed" means this is fixed elsewhere.

**Fix steps:**
1. Search the entire repo for every use of `useCallback(` and cross-check that the same file's top-level React import includes `useCallback`. Do this programmatically, not by memory of which files were touched — e.g.:
   ```bash
   grep -rl "useCallback(" src/ | xargs -I{} sh -c 'grep -q "useCallback" <(head -20 "{}") || echo "MISSING IMPORT: {}"'
   ```
   (Adjust the grep to actually check the import line specifically, not just any mention in the first 20 lines — refine until it reliably flags real misses without false positives.)
2. Also check for the same mistake with `useMemo` and `useEffect` if any were added/touched in the same commit — same class of bug could exist there too.
3. Fix every file found by adding the missing name to the existing `import { ... } from "react"` line (don't add a second import line for react).
4. Confirm fix by:
   - `npx tsc --noEmit` (should still pass, but re-run per file group as issues are found)
   - **Manually loading each affected page in a real Android build** (not just relying on `npm run build` passing — the error only surfaces at runtime and specifically on Android per the user's report) — BrandHub, Executive Console, Post Management, and any other page touched in `d019059`.
5. Report back the full list of files that had the missing import, so it's clear how widespread this was.

**Do not** re-run the exhaustive-deps lint fix from scratch — just patch the missing imports. The dependency-array logic itself is not in question here, only the import statements.

---

## 🟡 Priority 2 — `LocalNotifications.then() is not implemented on android`

**Symptom:** Repeated `unhandled_promise` rejections in the error log, all reading `Error: "LocalNotifications.then()" is not implemented on android`, occurring on multiple pages (`/post-management`, `/tribe-admin/...`, `/gatekeeper`, `/pending`). Not a visible crash — logged silently.

**Root cause (likely):** Somewhere in the codebase, a Capacitor `LocalNotifications` API call is being chained with `.then()` directly, but the Android implementation of that specific plugin method either isn't registered or returns something that isn't a real thenable — causing this promise rejection every time that code path runs on an Android device/build.

**Fix steps:**
1. Search for all `LocalNotifications` usages: `grep -rn "LocalNotifications" src/`.
2. Identify which specific method is being called with `.then()` — likely something like `LocalNotifications.schedule(...).then(...)` or `.requestPermissions().then(...)`.
3. Check the installed `@capacitor/local-notifications` version against Capacitor's Android implementation docs for that method — confirm whether it's genuinely unimplemented on Android or whether it needs `await` instead of `.then()`, or a permissions check before calling.
4. Wrap the call properly — likely needs a `try/catch` around an `await`, or a platform check (`Capacitor.getPlatform() === 'android'`) before calling if the feature genuinely isn't supported yet on Android and should degrade gracefully instead of throwing.
5. Confirm the fix by reproducing on the same pages listed in the error log on an actual Android build, not just a browser/dev preview.

This one is not blocking — batch it after Priority 1 is confirmed fixed.

---

## Reporting

For both issues, after fixing:
- List every file changed
- Confirm what was tested (device/platform, not just build output)
- Note if either bug is present on iOS/web too, or Android-only

# Mijedu — Task Report

Date: 2026-08-04
Scope: execution of `mijedu-agent-prompt.md` (3 tasks)

---

## Task 1 — Remove mandatory student-ID verification at signup

Student ID number is now **optional**, **private**, and **editable** by the owner (visible only to: self, own tribe admin, super admin) — enforced at the data layer.

### Server-side (migration `accept_students_immediately` — already applied live)
- `handle_new_user()` now creates profiles with `is_verified = true`.
- `can_write_content()` no longer gates on `is_verified` (only checks a profile row exists).
- `profiles` keeps ID columns (`student_id_number`, `student_id_url`, `student_id_card_url`, `verification_code`). `authenticated` role has INSERT/UPDATE on these **but not SELECT** — the number is unreadable via the direct API; only RPCs expose it.
- RPCs (SECURITY DEFINER): `get_my_student_id()` (owner), `admin_get_student_id_numbers(...)`, `admin_get_student_id_urls(...)` (tribe-scoped).
- `profiles_update` RLS: owner may update own row except `points`/`role`/`is_verified` — so self-editing `student_id_number` works.

### Frontend (changed)
- `src/components/portal/StudentTab.tsx` — ID optional (masks & duplicate checks only run when a value is provided); label "Student ID Number (optional)" + hint.
- `src/components/settings/ProfileSection.tsx` — new optional "Student ID Number" field in Settings; loads via `get_my_student_id()` RPC, saves through `profiles_update`; blank save clears to `null`.
- `src/pages/TribePending.tsx` — removed `is_verified: false` on tribe select and the "waiting for approval" branch; redirect now keyed on `tribe_id` → `/feed`.
- `src/pages/Index.tsx` — removed `VerificationGate` modal + trigger.
- `src/pages/Auth.tsx` — copy no longer promises a "verified" account.
- Deleted (no remaining references): `src/components/VerificationGate.tsx`, `src/components/PendingVerificationOverlay.tsx`.

### Kept (per user decision)
- Admin ID-review screens (`VerificationStation`, Gatekeeper queue, `QuickApproveCard`, `StudentIdLookup`) remain; the queue simply sits empty (0 unverified / 0 queued rows live).
- `/queue` + `QueueDashboard` left in place (only triggers on `status === 'queued'`, orphaned).

---

## Task 2 — Fix `database error, code: P0001` on Create Post / Create Story

### Root cause (reported before changing)
`validate_storage_upload()` — a BEFORE INSERT/UPDATE trigger on `storage.objects` from `storage_hardening`. Its `post-media` MIME allowlist was too narrow and it hard-raised on missing MIME / size → `P0001` on both Create Post and Create Story (they share the `post-media` bucket).

### Fix (migration `fix_p0001_storage_allowlists` — already applied live)
Verified the **live** function def matches the fixed version:
- Broad `post-media` allowlist (images, video, audio, PDF/Office/text, `octet-stream`).
- `_max_mb := 50`.
- Size only hard-fails when above the cap; unknown/empty MIME is allowed (defense-in-depth only).
- No other triggers on `posts`/`stories`.

No frontend code change was required. Soft client-side `is_verified` gates in `CreatePostModal` / `SocietyFeed` were left in place (they only block legacy unverified profiles, of which there are 0).

---

## Task 3 — Premium pre-login welcome / landing page

- `src/pages/Welcome.tsx` — dark purple/pink landing page: hero, phone mockup, live stats (tribes/profiles counts via Supabase), features, 3-step flow, CTA band, footer with terms accordion + `mailto:help@mijedu.app`. Mobile-first, Sora font, theme tokens (`--primary` 270 91% 65%, `--secondary` 330 90% 65%).
- `src/App.tsx` — added `<Route path="/welcome" ...>`; `RootRedirect` already sends logged-out users to `/welcome` (previously a 404).

---

## Verification
- `npm run build` — **passed** (✓ built in 4m 54s; includes the `Welcome` chunk).
- `npm run lint` — 226 problems, all pre-existing `@typescript-eslint/no-explicit-any` across the codebase (incl. `supabase/functions`). Build is the gate and passes.

---

## Notes / Honest gaps
- No live end-to-end test of a fresh signup → post/story flow (no real user auth available). Server-side state verified via live SQL.
- The Welcome footer "About" link points at a `ProtectedRoute`; a logged-out user clicking it bounces to `/auth` (left as-is).
- `Index.tsx` and `/queue` are now orphaned/dead routes left in place.
- Files committed with this report: the task code changes (Tasks 1 & 3), the two server-side migration files, and this report. Not committed: `docs/LAUNCH_CONTENT.md`, `docs/launch-graphics/`, `kimi-debug-session_-20260804-133339/` (+ `.zip`), `mijedu-agent-prompt.md` — unrelated or session-crash archives.
- Prior crash note: `kimi-debug-session_-20260804-133339/` is a debug export that died at turn 0 with a provider error (`"The reasoning_content in the thinking mode must be passed back to the API"`); a harness/provider bug, not app code.
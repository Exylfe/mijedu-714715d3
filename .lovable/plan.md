# MIJEDU Phase 1 — University Isolation & Security Hardening

Each stage ends with a stop for your approval. Nothing changes the live database until you have reviewed and approved that stage's SQL.

## How each stage runs
1. **Inspect:** read-only queries against the live Supabase project (policies, functions, grants, triggers, storage rules), plus the matching source files.
2. **Draft:** one migration per stage. Each comes with a verification script and a rollback that does not reopen private data.
3. **Approve:** I show you the SQL and the tests. Nothing runs until you approve.
4. **Apply and verify:** run the migration, re-query the live catalog, run the persona tests, check the logs.

## Stages
- **Stage 0: Baseline (read-only).** Inventory the live state: every policy on the affected tables, all overlapping or permissive policies, every SECURITY DEFINER function with its owner, search path and EXECUTE grants, overloads, views (`hot_posts`), triggers, storage policies, and table/column grants. Compare all of this with the repository migrations, then list which frontend files depend on each item. Deliverable: an inventory report saved under `.lovable/reviews/`. **Gate.**
- **Stage 1: Identity helpers.** Make `tribes.id` the single source of truth for which university someone belongs to. Run data-quality checks for mismatched `tribe`/`tribe_id` values and report them only, with no data changes. Add these helpers, each taking an explicit `_uid uuid`: `current_user_tribe_id`, `is_admin_for_tribe(_uid, _tribe_id)` and `can_read_post(_uid, _post_id)`. Admin scope comes from `user_roles.tribe_id`, with the profile as a checked fallback. Each helper gets `SET search_path = public` and EXECUTE revoked from public/anon. **Gate.**
- **Stage 2: Posts, comments, reactions, feed.** Replace every live policy on these tables, using the names found in Stage 0. Add a BEFORE INSERT/UPDATE trigger that sets or locks `user_id`, `tribe_id`, `target_tribe` and `is_announcement`. Only admins of that university or super admins can create announcements. Comments and reactions follow `can_read_post`. Rebuild `hot_posts` with `security_invoker` and the same columns and ordering. **Gate.** Tests use direct API requests.
- **Stage 3: Rooms and messages.** Remove the override that lets a linked post grant room access. Room access follows the room's own `tribe_id`; global rooms stay open. `create_discussion_room` takes the university from the post, and the old `p_tribe` signature is kept only as a compatibility wrapper. **Gate.**
- **Stage 4: Stories and course documents.** Stories are scoped by university and must not be expired. Course document details and the files themselves follow the same access rule, and file access is matched to the document record instead of folder names. **Gate.**
- **Stage 5: Profiles and sensitive fields.** Revoke the ability to change `tribe`/`tribe_id` directly. University reassignment goes through an admin function. Revoke read access to the sensitive columns: WhatsApp number, ID number, ID image and card links, verification code, push token. Expose them only through controlled functions: own profile, seller contact (WhatsApp only, for active listings), and admin lookup. All `select('*')` profile reads are changed first. **Gate.**
- **Stage 6: Admin functions and roles.** Remove the client-supplied `admin_tribe` from every student-ID, verification and ID-clearing function. Each admin's university comes from the database. Drop obsolete versions of these functions. Tighten who can see `user_roles`. **Gate.**
- **Stage 7: Storage.** `student-ids`: the owner, an admin of the same university, or a super admin. `course-documents`: access matched to the document record. Also review `post-media`, `avatars` and `banners`. **Gate.**
- **Stage 8: Frontend.** Update `CreatePostModal`, `PostCard`, `VerificationStation`, `IDLookup`, `StoryTray`, `Rooms`, `useCourses` and the profile hooks. Show clear messages when access is denied, and clear cached data when a user's university changes.
- **Stage 9: Testing.** Seven personas: UNIMA student, MUBAS student, student from another university, UNIMA admin, MUBAS admin, super admin, and anonymous visitor. Tests are SQL scripts that impersonate a user via `set_config('request.jwt.claims')`, plus a Playwright regression run. Results go into a test report.
- **Stage 10: Production deployment.** Backup confirmation, then deploy in order, verify each batch, and write a monitoring checklist and sign-off report.

## What I need from you
- **Test accounts.** Live-account tests in Stages 2–9 need real test accounts for each persona. Without them I can only run the SQL tests that impersonate users.
- **No staging database.** This project has no separate staging database; migrations apply directly to your Supabase project. Confirm a backup or point-in-time restore before Stage 2.
- **Leaked-password protection.** This still has to be turned on in the Supabase dashboard.

## Technical notes
- Schema-only changes: no data is migrated or deleted. Data-quality problems are reported, not fixed automatically.
- Policies are always replaced using the live list of policy names, never assumed names.
- Every SECURITY DEFINER function is reviewed for owner, search path, grants and caller checks.
- The first step after approval is Stage 0 only: read-only, with a report back to you.

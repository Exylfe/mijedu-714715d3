# MIJEDU live security hardening plan

Read-only inspection completed on 2026-12-21. No application code, migrations, database objects, settings, functions, or data were changed. Live findings below come from catalog queries; no exploit, truncation, signup, or write test was executed.

## 1. Verified current state

| Finding | Current evidence and decision |
|---|---|
| Broad table ACLs | Confirmed. 65 public tables have explicit `anon` grants. The named tables generally expose `SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRUNCATE, TRIGGER, MAINTAIN` to both `anon` and `authenticated`. `profiles` is narrower at table level but still has unnecessary anonymous write/structural grants and an anonymous column grant on `last_active_at`. No live policy on any public table targets `anon` or `PUBLIC`, so anonymous table grants currently provide no intended product behavior. RLS is enabled, but `TRUNCATE` is not constrained by it. |
| `profiles_update` | Confirmed. `USING` is self OR `is_admin`, and `is_admin` includes every campus admin. Its `WITH CHECK` also gives admins the unrestricted branch. A campus admin can therefore target profiles outside their campus for every column for which `authenticated` has `UPDATE`; existing column grants and triggers limit some fields but do not provide campus isolation. |
| Invite acceptance | Confirmed critical. One overload exists: `accept_entity_invite(p_token uuid, p_user_id uuid DEFAULT NULL)`. It is `SECURITY DEFINER`, owned by `postgres`, executable by `PUBLIC`, `anon`, and `authenticated`, and uses `COALESCE(p_user_id, auth.uid())`. It checks token status/expiry but not caller identity or invited email. A caller can supply another user ID; even an anonymous caller passes the `_uid IS NULL` check by doing so. `Invite.tsx` intentionally supplies only the token, while the live `handle_new_user` trigger supplies `NEW.id`. |
| Course versus library tables | They are separate flows. `course_documents` is the personal AI-course metadata flow in `useCourses.ts`; `library_courses/documents/chunks` power the shared Librarian. Library SELECT policies currently allow every signed-in user to read every course/document/chunk. Any signed-in user can insert courses and chunks directly. `match_library_chunks` is authenticated-only and checks `auth.uid()`, but does not check course access. |
| Duplicate triggers | Confirmed exactly. Both `on_reaction_change` and `trg_sync_fire_count` fire after reaction INSERT/DELETE and call the same `sync_fire_count()`. Both `on_room_message_insert` and `trg_room_activity` fire after message INSERT and call the same `update_room_last_activity()`. There are no differing conditions. Each reaction/message currently causes the same update twice. |
| Anonymous definer functions | Thirty-four were inventoried. Some have useful internal authorization checks, but `accept_entity_invite` is unsafe; `get_room_lifecycle_stats` and `get_room_message_counts` have no caller/room authorization; trigger/event-trigger functions also retain unnecessary direct EXECUTE grants. `admin_set_entity_verified` checks roles, but lets any campus admin verify any brand or library course because it uses global `is_admin`. This must not be handled by a blanket revocation. |
| Student-ID storage | The later fix is live. `student_ids_select_own` permits the owner or `can_admin_view_user_folder(first_path_segment)`. That helper permits a super admin or a campus admin for the folder owner's `user_tribe_id`. The earlier global `is_admin` rule is no longer present. Both buckets are private. Preserve this policy. |
| Course-document storage | Current policy checks the third path segment against `auth.uid()` and otherwise permits global `is_admin`. All 11 existing objects match the library layout `library/{course_id}/{user_id}/{filename}` through their third segment. `useCourses.ts` instead writes `{user_id}/{course}/{filename}`, so its third segment is the filename; this personal flow does not match the live policy. There are currently zero `course_documents` rows. |
| WhatsApp | Current authenticated column grants intentionally expose `whatsapp_number`; `ProfilePage`, `ProfileCardOverlay`, and `ProductDetailModal` use it for contact. Product contact first uses a product WhatsApp link, then the seller profile number. Keep this behavior in the minimal-risk pass. Anonymous profile access remains blocked by RLS. |
| `hot_posts` | Confirmed `security_invoker=true`. Its query reads `posts` and joins `profiles`; current post RLS supplies the campus/public restriction. Do not replace or weaken the view. |
| Earlier review | The November review is historical. Its stages 1–3 are now visible live: `can_read_post`, campus-scoped post/comment/reaction/story policies, tenant helpers, scoped student-ID RPCs, and the newer student-ID storage helper all exist. It must not be reused as the current inventory. |

## 2. Additional vulnerabilities to include

1. **Global campus-admin authority:** live `is_admin` branches extend beyond profiles. Comments, stories, rooms, personal course documents, library content, brands, products, shops, points, reports, analytics, support, rosters, and verification records contain global or insufficiently scoped admin branches. Platform-wide brands/banners and other commercial resources must not be mutable by a campus admin.
2. **Queue administration:** `promote_queue(_tribe_id)` requires only global `is_admin`; campus admin A can promote campus B's queue.
3. **Room metadata RPCs:** anonymous callers can obtain global lifecycle aggregates and message counts for arbitrary room IDs, bypassing room RLS.
4. **Service-role Edge Functions:** `librarian-courses` lets any authenticated user create/backfill a course for any tribe; `librarian-ingest` lets any authenticated user ingest into any course and validates only that the URL belongs to this Supabase project. Service role bypasses RLS, so table policies alone cannot fix these paths.
5. **AI retrieval caller mismatch:** `librarian-chat` and `ai-chat` call the `auth.uid()`-guarded `match_library_chunks` through a service-role client. Switch retrieval to the caller-JWT client and test it; no live AI invocation was made during inspection.
6. **Personal document metadata:** `courses_select` treats `tribe IS NULL` as readable by every signed-in user. Null must mean owner-only, not shared.

## 3. Database changes, in rollout order

Each item is a separate migration created through the migration tool after explicit approval. Use the live object names captured immediately before implementation; do not rely only on historical policy names. Keep `service_role` grants unchanged.

### Gate 0: evidence and recovery

- Require confirmation of a usable Supabase backup or PITR window before the first migration. Backup/PITR is **not confirmed** by the available tools.
- Save current ACLs, column ACLs, policies, function definitions/grants, trigger definitions, storage policies, and view options in a new implementation-time review report.
- Prepare positive/negative persona fixtures and run the baseline tests without destructive actions.

### Migration 1: `<timestamp>_remove_unnecessary_table_privileges.sql`

Priority: critical, low product risk.

- Explicitly `REVOKE ALL` from `anon` on the 65 live public tables. This matches current RLS because no anonymous table policy exists; do not add anonymous policies as part of this change.
- Separately revoke the anonymous column grant `SELECT(last_active_at)` on `profiles`.
- On every live public table, revoke `TRUNCATE, TRIGGER, REFERENCES, MAINTAIN` from `anon` and `authenticated`. These are not required by PostgREST CRUD or Realtime.
- On the named tables, remove authenticated table privileges with no corresponding policy: `DELETE` on `rooms` and `entity_invites`; `UPDATE` on `course_documents`, `library_chunks`, `post_comments`, `post_reactions`, and `stories`; `UPDATE, DELETE` on `room_messages`.
- Preserve authenticated CRUD wherever a live policy uses it, all existing column-level profile permissions except the anonymous grant, and all service-role access.
- Verification: catalog assertions plus anonymous and signed-in CRUD smoke tests. Explicitly prove that a non-owner authenticated role cannot `TRUNCATE` a disposable test table; never run that check against a production table.

### Migration 2: `<timestamp>_secure_entity_invite_acceptance.sql`

Priority: critical; preserve signup and invite compatibility.

- Add a private internal function, tentatively `accept_entity_invite_internal(p_token uuid, p_user_id uuid, p_expected_email text)`, containing token, expiry, email, membership, and invite-status logic. Revoke EXECUTE from `PUBLIC`, `anon`, and `authenticated`; allow the definer signup trigger to call it as its owner.
- Update only the invite branch of `handle_new_user()` to call the internal function with `NEW.id` and `NEW.email`. Preserve all existing student, brand, media, role, and profile creation behavior and the existing `on_auth_user_created` trigger.
- Keep the existing two-argument public signature so `Invite.tsx` and generated RPC callers do not break, but reject any non-null `p_user_id` supplied through the public RPC. Derive the user exclusively from `auth.uid()`, require a verified session, and compare the invite email case-insensitively with the caller's `auth.users.email`.
- Revoke public/anon EXECUTE on the public acceptance function and retain authenticated/service-role execution. Keep `get_entity_invite(token)` anonymous because the public invite page intentionally uses the token as its secret.
- Verification: valid signed-in invite succeeds; wrong-email, anonymous, supplied-user-ID, expired, and already-used attempts fail without changing membership or invite status. New invited signup auto-accepts exactly once, and ordinary student/brand/media signup still completes.

### Migration 3: `<timestamp>_remove_duplicate_maintenance_triggers.sql`

Priority: high correctness/performance, narrow change.

- Drop only `on_reaction_change` and `on_room_message_insert`; retain `trg_sync_fire_count` and `trg_room_activity`.
- Revoke direct EXECUTE on trigger/event-trigger functions from `PUBLIC`, `anon`, and `authenticated`, including `handle_new_user`, `bump_support_thread_activity`, `check_tribe_population_limit`, `enforce_pin_cap`, `sync_fire_count`, `update_room_last_activity`, `validate_storage_upload`, and `rls_auto_enable`. Trigger execution does not require client RPC grants.
- Verification: exactly one intended trigger remains per event; reaction insert/delete updates `fire_count` once and correctly, room activity updates correctly, storage validation still runs, and signup still runs.

### Migration 4: `<timestamp>_scope_admin_and_room_authorization.sql`

Priority: high.

- Replace `profiles_update` with self, super-admin, or `is_campus_admin_for(auth.uid(), user_tribe_id(target_user))` access in both `USING` and `WITH CHECK`. Preserve self-edit fields, protected-field checks, initial onboarding behavior, and the tenant-change trigger. A campus admin must pass both old-row and new-row scope checks.
- Make `admin_set_entity_verified` super-admin-only for tribes, brands, and library courses. `Gatekeeper.tsx` already renders `VerifiedEntitiesSection` only for super admins.
- Scope `promote_queue` to a super admin or `is_campus_admin_for(auth.uid(), _tribe_id)`.
- Add a super-admin check to `get_room_lifecycle_stats`. Filter `get_room_message_counts` with `can_access_room(room_id, auth.uid())`; revoke PUBLIC/anon EXECUTE and retain authenticated execution.
- Replace global admin branches while preserving owner/member branches:
  - Campus content: comments/reports/views use the parent post tenant; rooms/stories use their own tenant; course documents use their explicit tenant, with null-tenant administration restricted to owner/super admin.
  - Marketplace: products, product categories/analytics, and student shops use the product/shop owner's `user_tribe_id`; brand-owned platform content is super-admin controlled.
  - Platform resources: brands, banners/banner views, promoted commercial content, and platform verification become super-admin-only rather than campus-admin accessible.
  - Remaining `is_admin` policies on points, hubs, rosters, support, notifications, logs, feedback, errors, roles, and verification requests are converted to target-row campus checks or super-admin-only checks according to whether the row is campus-owned or platform-owned. Update `can_admin_modify`/`is_same_tribe_admin` to use UUID tenant helpers rather than profile text equality.
- Remove PUBLIC/anon EXECUTE from internal admin, role, membership, room, own-profile, activation, and enrollment functions while retaining authenticated EXECUTE where policies or clients need it. Do not revoke the intentional anonymous signup/invite reads listed below.
- Preserve anonymous EXECUTE only for reviewed compatibility RPCs: `get_entity_invite`, `corporate_id_taken`, `profile_id_taken`, `validate_id_against_masks`, `verify_student_roster`, and `verify_student_roster_v2`. Test these flows before and after; any later tightening of roster matching/enrollment binding is a separate migration, not an incidental grant change.
- Verification: campus admin A has the same allowed moderation inside A but no read/write/RPC effect on B; super admin retains global operations; business accounts gain no campus-admin authority.

### Migration 5: `<timestamp>_scope_library_and_course_file_access.sql`

Priority: high; deploy the compatible Edge Function changes in section 4 immediately before this migration.

- Add `can_access_library_course(_course_id uuid, _uid uuid)`: allow same-campus users, explicitly joined `hub_members`/`user_library_courses` members, that campus's admins, and super admins. This preserves deliberate cross-campus memberships while blocking unaffiliated direct-ID reads.
- Keep non-sensitive `library_courses` catalog discovery available to signed-in users. Scope create/update/delete to the caller's campus or super admin; direct chunk writes are service-role-only. Library document ingestion remains service-role-only through the audited Edge Function.
- Scope `library_documents` and `library_chunks` SELECT with the helper. Replace `match_library_chunks` so the same helper is mandatory before returning chunks; keep it authenticated-only and its existing signature unchanged.
- Change `course_documents` so null tribe is owner/super-admin-only; explicitly shared rows remain same-campus. Scope admin deletion to that campus.
- Replace course-document storage SELECT/INSERT policies with explicit path-aware rules:
  - Existing `library/{course_id}/{user_id}/{filename}` objects require course access, and uploads require the third segment to be the caller.
  - New personal objects use `personal/{course_key}/{user_id}/{filename}`; only that owner and authorized same-campus/super admins can read them, and uploads require the caller in the third segment.
  - Preserve all 11 existing object paths and the private bucket setting; no file moves or data rewrite.
- Leave `student_ids_select_own` and `can_admin_view_user_folder` unchanged except for regression tests.
- Verification covers direct table IDs, vector RPC calls, signed URLs, object paths, service-role ingestion, and both personal and shared library flows.

## 4. Frontend and Edge Function changes

These are separate from migrations and must not be bundled into a database-only approval.

1. `supabase/functions/librarian-chat/index.ts`: use the existing caller-JWT `userClient` for `match_library_chunks`; surface retrieval errors rather than silently treating unauthorized retrieval as an empty library.
2. `supabase/functions/ai-chat/index.ts`: use the existing authenticated caller client for the same RPC, not the service-role client.
3. `supabase/functions/librarian-courses/index.ts`: derive allowed tribe from the caller's database profile unless a database role check confirms super admin; validate all fields and do not permit arbitrary cross-campus creation/backfill.
4. `supabase/functions/librarian-ingest/index.ts`: verify course access, require the signed URL path to equal `library/{course_id}/{caller_id}/...`, and reject mismatched course/user paths before downloading or writing. Service-role ingestion then continues to work after RLS tightening.
5. `src/hooks/useCourses.ts`: switch new personal uploads to the `personal/{course_key}/{user_id}/{filename}` convention supported by Migration 5; keep owner-only fetch/delete behavior and use signed URLs for the private bucket where a file must be opened.
6. `src/components/gatekeeper/RoomLifecycleCard.tsx`: render only for super admins if its parent does not already guarantee that role.
7. No change is required in `src/pages/Invite.tsx` for the compatible RPC signature. No WhatsApp changes are planned in `ProfilePage.tsx`, `ProfileCardOverlay.tsx`, or `ProductDetailModal.tsx`. No `hot_posts` change is planned.

Deploy items 1–4 before Migration 5 because they are compatible with both old and new rules. Deploy item 5 with or immediately after Migration 5. Run the existing unit tests, typecheck, Edge Function tests, and authenticated browser regression after each deployment.

## 5. Required verification matrix

Use dedicated test identities and fixtures in campuses A and B. Exercise normal UI calls and direct PostgREST/RPC/storage calls with known IDs; UI hiding is not evidence of authorization.

| Persona | Required positive and negative checks |
|---|---|
| Student A | Reads public and A-private posts, comments, reactions, rooms/messages, and unexpired A stories; cannot read/write B-private equivalents by direct ID. Reads own personal course documents/files and same-campus or joined library content; cannot read unjoined B chunks/documents or insert chunks. Updates permitted fields on own profile only, accepts only an invite addressed to own email, reads own student-ID file, and can use a seller's WhatsApp contact while signed in. |
| Student B | Repeat the complete matrix in reverse, including attempts to spoof A IDs, room IDs, course IDs, storage paths, invite user IDs, and profile tenant fields. Confirm public cross-campus posts and explicitly joined library memberships still work. |
| Campus admin A | Performs existing moderation only inside A: profiles, comments, rooms, stories, queue, points, support, rosters, and student-ID files. Every equivalent B attempt fails, including `promote_queue`, admin RPCs, direct profile updates, signed student-ID URLs, room counts, and library ingestion. Cannot verify brands/hubs or alter platform banners/commercial records. |
| Campus admin B | Mirror admin A, especially attempts against A after being assigned a valid B role. Verify role grants do not expose A roles or private analytics. |
| Super admin | Retains intended global profile, moderation, entity verification, lifecycle statistics, library, storage, business, and queue operations. Confirm definer functions still enforce `auth.uid()` rather than trusting supplied admin IDs. |
| Business/brand account | Manages only its own brand/team/products and seller contact details. Accepts a matching brand invite but cannot accept for another user/email, consume a tribe invite, read student-ID files, administer a campus, or retrieve another brand's commercial records. Signed-in buyer contact to an active seller's WhatsApp remains functional. |
| Anonymous visitor | Has no public-table CRUD/TRUNCATE access and no room/chunk/profile/student-ID/course-file access. Can use valid public invite lookup and reviewed signup validation RPCs only; cannot accept an invite even by supplying `p_user_id`. Current anonymous product/profile behavior remains unchanged; no new anonymous WhatsApp exposure is introduced. |

Cross-cutting assertions:

- ACL catalog matches the intended grant list; no PUBLIC/anon EXECUTE remains on internal definer or trigger functions.
- A matched-email signup trigger auto-accepts an invite; expired/reused/wrong-email invites fail atomically without partial membership.
- Student-ID owner, same-campus admin, other-campus admin, super admin, and anonymous signed-URL tests all pass.
- Course documents and library documents are tested separately; personal null-tenant metadata is never visible to another student.
- Reaction and room trigger counts are exactly one and resulting counters/timestamps remain correct.
- `hot_posts.reloptions` still contains `security_invoker=true`; campus B cannot obtain campus A-private rows through the view.
- WhatsApp marketplace contact, public posts, joined cross-campus libraries, brand/media signup, and ordinary student signup pass regression tests.

## 6. Rollback and approval gates

- No backup or PITR snapshot is currently verified. Database implementation remains blocked until the user confirms its existence and recovery scope in Supabase.
- Before each migration, save exact live DDL/ACL definitions. Rollback scripts may restore only the specific functional object that regressed; they must not re-enable anonymous table access, TRUNCATE, the vulnerable invite body, or broad admin policies as a convenience.
- Prefer a forward fix for authorization regressions. Duplicate-trigger drops and compatible path/RPC changes have narrow reversible definitions. Full data recovery depends on the unverified backup/PITR and cannot currently be promised.
- Approval order: Gate 0, Migration 1, Migration 2, Migration 3, Migration 4, compatible Edge Function deployment, Migration 5 plus personal-upload code, then full persona regression. Pause after any failed negative test; do not proceed to the next stage.

# Phase 1 — Stage 0 Live Security Inventory (read-only, 2026-11-26)
Source: live Supabase catalog (pg_policies, pg_proc, grants), not repo migrations.

## Live policies (exactly one per command — no duplicate/historical leftovers)
| Table | Finding |
|---|---|
| posts | SELECT `NOT is_hidden OR owner OR is_admin` — **private posts readable cross-campus**. INSERT only checks owner (no tribe/announcement check). UPDATE: owner may change tribe_id/target_tribe/is_announcement. |
| post_comments / post_reactions | SELECT `true` — **cross-campus leak**. INSERT not tied to post access. |
| rooms / room_messages | via `can_access_room` — linked visible post overrides room tribe (**leak**). |
| stories | SELECT `true`, no expiry/tribe check. |
| course_documents | SELECT `true` (metadata). |
| profiles | `profiles_select_public USING true` — all columns incl. WhatsApp readable. UPDATE lets owner change tribe/tribe_id. |
| user_roles | SELECT: any tribe admin sees all roles. |
| storage student-ids | SELECT owner OR `is_admin` — **any tribe admin reads every campus's IDs**. |
| storage course-documents | folder-name based, not record based. |
| post-media/avatars/banners | public read (intentional). |

## Functions (all SECURITY DEFINER, owner postgres, search_path=public)
- `admin_get_student_id_urls/_numbers(uuids, admin_tribe)` — **NULL admin_tribe bypasses campus scope**; client-supplied.
- `admin_set_verification`, `admin_clear_student_id` — scope from client `admin_tribe` text.
- Anon has EXECUTE on: is_admin, is_super_admin, is_tribe_admin_of, can_access_room, can_write_content, all admin_* (they self-check auth.uid(), but grants should be tightened).
- `create_discussion_room(p_post_id,p_title,p_tribe)` — trusts client p_tribe.
- `is_tribe_admin()` does **not exist**; `is_tribe_admin_of(uuid)` does. No `current_user_tribe_id` / `can_read_post` yet.
- Views (`hot_posts`, `following_feed`, `profiles_public`, …) already `security_invoker=true` → inherit posts leak, fixed with posts RLS.

## Data quality (report only, no changes)
- 34 profiles; 2 have `tribe` text but NULL `tribe_id`; 0 text/UUID mismatches.
- 0 tribe_admin roles missing `tribe_id` → `user_roles.tribe_id` is reliable for admin scope.
- 1 post with target_tribe but NULL tribe_id; posts visibility: 6 public, 3 private.
- 1 room with a non-global tribe text.

## Gate
Stage 1 migration (helpers only, no policy changes) is ready to draft. Before Stage 2, confirm a backup/PITR exists (no staging DB).

## Stages 1–3 applied (2026-11-27, user approved all stages; test data only)
Helpers (user_tribe_id, current_user_tribe_id, is_campus_admin_for, tribe_id_by_name, can_read_post, can_admin_view_user_folder); new RLS on posts, comments, reactions, rooms, stories, course_documents, user_roles, student-ids storage; post tenant-stamping trigger; self-campus-switch block; admin ID RPCs scoped from user_roles; anon EXECUTE revoked on admin/helper RPCs.
Verified by simulated sign-ins: NCE students see NCE private post; CU / Corporate Brands students do not; all see 6 public posts.
Not done: WhatsApp column still readable (app contact buttons depend on it).

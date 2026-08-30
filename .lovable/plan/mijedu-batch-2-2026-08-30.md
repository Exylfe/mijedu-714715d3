# MIJEDU — Batch 2

Implemented in the order you gave.

## 1. AI Tutor daily limit (3 questions/day, free tier)

The `ai_usage` table already exists (per-user, per-scope, windowed counter) and the AI edge functions already call the `ai_usage_tick` RPC — but the tutor currently caps per *session*, not per *day*.

- Add a `day` scope check with a 24h window and limit of 3 to both `ai-chat` (when a course/document context is used) and `librarian-chat`, before any AI provider call.
- Change the guard to fail **closed** for the daily cap (the existing minute limit fails open if the RPC is missing — the cost cap should not).
- Return HTTP 429 with a friendly message: "You've used your 3 free questions today. Come back tomorrow!"
- Frontend (`useAIChat`, `Librarian`) surfaces that exact message as an in-chat notice, plus a small "questions left today" counter.
- Admin exemption: super admins bypass the cap.

## 2. AI Tutor providers — OpenAI embeddings + Gemini answers

Today both functions route through the Lovable AI Gateway. New behaviour, all server-side:

- **Embeddings**: call OpenAI `text-embedding-3-small` directly with `OPENAI_API_KEY` when that secret exists. Keep 768 dimensions so existing vectors in `library_chunks` stay compatible.
- **Answers**: Gemini `gemini-1.5-flash` via `GEMINI_API_KEY` as primary.
- **Fallbacks**, in order: direct provider key → Lovable AI Gateway (current behaviour) → OpenAI `gpt-4o-mini` for chat. Selected by a single provider config block at the top of a shared helper so switching primary is a one-line change.
- Shared helper `supabase/functions/_shared/ai.ts` used by `ai-chat`, `librarian-chat` and `librarian-ingest` so embeddings stay identical across ingest and query.
- Note: I don't see `OPENAI_API_KEY` or `GEMINI_API_KEY` on this project. If they only live in your external Supabase project the functions will pick them up there; otherwise I'll prompt you to add them.

## 3. Unverified Student ID flag (tribe members only)

Applies only to profiles that have a `tribe` and are student-type (not brand, hub, or tribeless accounts).

- **Gatekeeper member list**: an amber "No Student ID" chip on each affected member card, plus a filter toggle to show only those members. Tribe admins see it scoped to their tribe; super admins see all. The ID value itself stays behind the existing admin-only RPC — the flag is a boolean only.
- **User-facing**: a dismissible banner on Settings and the profile page prompting the student to add their Student ID, linking straight to the field, explaining it unlocks full posting/selling.

## 4. Real online status

- Add `profiles.last_active_at` (timestamptz) plus an `update_last_active()` RPC.
- A `usePresence` hook heartbeats every 60s while the tab/app is in the foreground (paused on `visibilitychange`, resumed on focus) — cheap on mobile data and battery.
- Green dot shows only when `last_active_at` is within 2 minutes; otherwise a muted dot with "last seen X ago" (via `date-fns`).
- Reuse this in the Gatekeeper member cards, where the dot currently encodes verification status — verification moves to its existing badge so the dot means presence only.

## 5. Reels auto-populate

Already the case: `/reels` queries all posts with `media_type` starting `video`, so any uploaded video shows up without a separate Reels upload. Two gaps to close:

- The "Following" scope only matches followed *tribes*; it will also include followed brands/hubs and your own posts.
- Videos posted to Bwalo/global with no `target_tribe` currently never appear under Following — they'll appear when authored by someone you follow.
- Add a Reels entry point in the bottom nav/menu and an empty state when a scope has no videos.

## Technical notes

- Migration: `profiles.last_active_at` + grants + an `update_last_active()` security-definer RPC (users update only their own row); index on `last_active_at` for admin queries.
- The daily cap uses the existing `ai_usage` table — no new table.
- Both AI keys are read only inside edge functions via `Deno.env.get`, never bundled client-side.
- No client-visible change to `student_id_number` exposure: the flag is derived server-side as `student_id_number IS NOT NULL`.

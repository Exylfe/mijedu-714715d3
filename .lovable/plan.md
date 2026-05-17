## Overview

Four cross-cutting upgrades to MIJEDU: memory-safe lists/files, local SWR caching, signup queue/capacity system, and relaxed 3-field whitelist matching.

---

## A. Memory-Optimized Data & File Fetching

**Pagination (15 items/batch)**
- Reuse existing `useCursorPagination` hook (pageSize = 15) across:
  - Bwalo Market (`src/pages/Market.tsx`, `FeaturedPartnerProducts`)
  - Tribe Feeds (`SocietyFeed.tsx`, `TribeFeed.tsx`, `Explore.tsx`)
  - Roster logs (`RosterUploader.tsx` preview/history)
- Replace any `.select('*')` without `.range()` with `.range(from, from+14)` ordered by `created_at desc, id desc`.
- Infinite scroll via `IntersectionObserver` sentinel that calls `loadMore()`.

**DOM Virtualization**
- Add `@tanstack/react-virtual` (~5KB) — already React-Query-friendly.
- Wrap long lists (feed, market grid, roster table) in a `VirtualList` component that unmounts off-screen rows.
- Keep estimated row heights; preserve current Tailwind styling.

**File Streaming**
- Add `papaparse` with `step:` callback for CSV (RosterUploader, CorporateWhitelist).
- For XLSX: use `xlsx` `read(..., { dense: true })` + row iterator; never store full sheet in state. Process in 500-row chunks with `requestIdleCallback`.
- Inserts batched at 500 rows via `supabase.from(...).insert(chunk)`; UI shows progress.
- Media uploads continue to use Supabase Storage URLs only — never base64 in state.

---

## B. SWR Local Cache (IndexedDB)

- Add `idb-keyval` (tiny) for IndexedDB access.
- New util `src/lib/swrCache.ts`:
  - `getCached<T>(key)`, `setCached(key, data)`, stores `{data, ts}`.
  - Hook `useSWR<T>(key, fetcher)`:
    1. Sync-read cache → instant render.
    2. Fire fetcher in background → update state + cache.
  - TTL = 48h; on read, if `Date.now()-ts > 48h` → delete + skip stale return.
  - Background purge on app mount: iterate keys, drop expired.
- Apply to:
  - `profile:{userId}` (AuthContext.fetchProfile)
  - `feed:tribe:{tribeId}:p0` (first page only)
  - `market:p0`
- Images: store only the public URL string (already the case); never read as blob/base64.

---

## C. Waiting Queue & Capacity Limiter

**Migration**
```sql
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',  -- 'active' | 'queued'
  ADD COLUMN IF NOT EXISTS queue_position int;

CREATE TABLE tribe_settings (
  tribe_id uuid PRIMARY KEY REFERENCES tribes(id) ON DELETE CASCADE,
  max_capacity int NOT NULL DEFAULT 1000,
  current_active_count int NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);
-- RLS: select=true, insert/update=is_super_admin
```

- `enroll_student(_tribe_id uuid)` SECURITY DEFINER RPC:
  - Locks `tribe_settings` row, compares counts, either increments + sets `active`, or assigns `queue_position = (max queue) + 1` and `queued`.
  - Returns `{status, queue_position}`.
- `promote_queue(_tribe_id)` admin RPC for when capacity is raised — promotes lowest queue_position to active.
- Trigger on `tribe_settings.max_capacity` update auto-promotes eligible queued users.

**Frontend**
- `StudentTab.tsx`: after `verify_student_roster` succeeds → call `enroll_student` post-signup.
- New `src/pages/QueueDashboard.tsx`:
  - Card showing "You are #N in line for {tribe.name}".
  - Realtime channel on `profiles` filtered to `user_id=eq.{id}` — when `status` flips to `active`, redirect to `/feed`.
- `App.tsx` route guard: if `profile.status === 'queued'`, force route `/queue` and block `/market`, `/feed`, etc.

---

## D. Relaxed 3-Field Whitelist

**Migration — replace `verify_student_roster`:**
```sql
CREATE OR REPLACE FUNCTION verify_student_roster_v2(
  _tribe_id uuid, _student_id text, _full_name text, _program text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM tribe_rosters
    WHERE tribe_id = _tribe_id
      AND lower(trim(student_id_number)) = lower(trim(_student_id))
      AND (
            lower(trim(full_name)) ILIKE '%'||lower(trim(_full_name))||'%'
         OR lower(trim(_full_name)) ILIKE '%'||lower(trim(full_name))||'%'
      )
      AND (
            lower(trim(program)) ILIKE '%'||lower(trim(_program))||'%'
         OR lower(trim(_program)) ILIKE '%'||lower(trim(program))||'%'
      )
  );
$$;
```

- `StudentTab.tsx`: collapse signup form to 3 required fields (ID, Full Name, Program). Faculty/Year become optional metadata stored on profile but not validated.
- On failure: inline alert `"Academic credential mismatch. Please double-check your Student ID, Full Name, or Program configuration against your official university profile."`

**Note on "unclaimed slot":** roster rows don't currently track claimed state. Add `claimed_by uuid` + `claimed_at` to `tribe_rosters`; verify_student_roster_v2 requires `claimed_by IS NULL`, then `claim_roster_slot()` RPC marks it claimed atomically during enroll.

---

## Files

**New:** `src/lib/swrCache.ts`, `src/hooks/useSWR.ts`, `src/components/VirtualList.tsx`, `src/pages/QueueDashboard.tsx`, one migration.

**Edited:** `Market.tsx`, `SocietyFeed.tsx`, `TribeFeed.tsx`, `Explore.tsx`, `RosterUploader.tsx`, `CorporateWhitelistSection.tsx`, `StudentTab.tsx`, `AuthContext.tsx`, `App.tsx`, `package.json` (+`@tanstack/react-virtual`, `idb-keyval`, `papaparse`).

**Risks:** Virtualization can break sticky/measure-dependent layouts — will test on Market grid first. Queue promotion under heavy signup load relies on row-level locks; acceptable for current scale.

**Out of scope:** Service-worker offline mode, image CDN transforms, server-side CSV ingest.

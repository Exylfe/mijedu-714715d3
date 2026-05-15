## Overview

Four features across Mijedu: PWA install prompt, Mijedu Verified badge system, member-capacity limits, and an internal architecture doc.

---

## 1. PWA Install Prompt

- `public/manifest.json` already exists. Confirm linked from `index.html` (add `<link rel="manifest">` if missing) plus `theme-color` meta. No service worker (per project guidance — manifest-only is enough for installability).
- New component `src/components/PWAInstallPrompt.tsx`:
  - Listens for `beforeinstallprompt`, stashes the event, and renders a dismissible top toast/banner: "Install Mijedu AI for fast access" with **Install** + **Dismiss**.
  - Install → calls `prompt()` on the saved event.
  - Dismiss → stores `mijedu-pwa-dismissed` in `localStorage` with a 14-day TTL so it doesn't nag.
  - Hidden when running inside Capacitor (`Capacitor.isNativePlatform()`) or when `display-mode: standalone` already matches.
- Mounted once inside `App.tsx` next to `<NetworkStatus />`.

---

## 2. Mijedu Verified Badge System

**Schema (migration):**
- Add `is_verified BOOLEAN NOT NULL DEFAULT false` to `tribes` and `brands`.
- Hubs = `library_courses` (per the user's SQL). Add `is_verified BOOLEAN DEFAULT false` and `member_limit INTEGER` there too.
- Note: existing RLS on `tribes`/`brands` already restricts UPDATE to super-admin / owner — sufficient.

**Shared UI:**
- New `src/components/VerifiedBadge.tsx` — small inline icon (BadgeCheck from lucide) wrapped in a purple→pink gradient circle, with tooltip "Mijedu Verified". Sizes: `sm` (inline next to names), `md` (profile headers).
- Drop-in usage next to display names in:
  - `TribeCard`, `TribePage` header, `TribeFeed` header
  - `BrandPage` header, `BrandHub`, `BrandManagementSection`, `FeaturedAdBanner`, `BillboardCard`, `SponsoredPost`
  - `LibraryProjects` cards + `Librarian` course header (hubs)
  - Explore tribe/brand listings

**Admin toggle:**
- Extend `src/components/gatekeeper/BrandManagementSection.tsx` and `TribeGrid.tsx` (and add a Hubs section in `Gatekeeper`) with a Switch column "Verified" that updates `is_verified` via Supabase. Visible only to `is_super_admin` (route already gated).

---

## 3. Capacity & Population Control

**Schema (migration):**
- Add `member_limit INTEGER` (nullable = unlimited) to `tribes`, `brands`, `library_courses`.
- Membership tracking — reuse what already exists where possible; add only what's missing:
  - **Tribes:** members are users with `profiles.tribe_id = <id>`. Count via `profiles`.
  - **Brands:** the brand owner only — capacity doesn't really apply, so we'll **skip enforcement on brands** but still expose the input (stored, no-op for now). *(Confirm in Q1.)*
  - **Hubs (library_courses):** create `hub_members` table per the user's SQL, with RLS (self-insert/delete, select own + admin all) and the `check_hub_population_limit()` trigger.
- Add a parallel trigger `check_tribe_population_limit()` on `profiles` (BEFORE UPDATE of `tribe_id`) that compares against `tribes.member_limit`. Surfaces the same friendly error.

**Admin UI:**
- "Member limit" numeric input added to:
  - Tribe edit modal in `TribeGrid` / `TribeModerationModal`
  - Brand edit in `BrandManagementSection`
  - Hub row in new Gatekeeper "Hubs" section
- Empty input = unlimited.

**Join enforcement (frontend):**
- Wherever a user joins (tribe selection in `Auth`/`TribePending`, "Add to My Projects" in `Librarian.tsx`):
  - Pre-check count vs limit; if full, toast: **"This Tribe has reached its maximum capacity limit."** (parameterized for Tribe/Hub/Brand).
  - Catch the trigger's `RAISE EXCEPTION` as a fallback and show the same toast.
- `LibraryProjects.tsx` "Add" path inserts into `hub_members` alongside `user_library_courses` (so trigger fires).

---

## 4. APP_ARCHITECTURE_AND_FEATURES.md

New root-level markdown file documenting:
- Stack overview (React/Vite, Supabase, Capacitor, Vercel).
- Auth & roles (user, tribe_admin, super_admin, vip_brand) + verification flow.
- Feeds (Society, Tribe, Following), posts/reactions/comments, stories, rooms.
- Market: brands, products, banners, billboards, sponsored posts.
- AI Assistant: General Chat (`ai-chat` edge function streaming via Lovable AI Gateway).
- Librarian: course-code search → `library_courses`, "Add to My Projects" → `user_library_courses`, Projects tab.
- Brain pipeline: PDF upload → `course-documents` bucket → `librarian-ingest` (chunk + embed via Gemini) → `library_chunks` (pgvector) → `librarian-chat` RAG matching via `match_library_chunks`.
- New features: PWA install prompt, Mijedu Verified system, capacity limits.
- For each feature: what it does, frontend files, edge function / table interactions.

---

## Files

**New:** `src/components/PWAInstallPrompt.tsx`, `src/components/VerifiedBadge.tsx`, `APP_ARCHITECTURE_AND_FEATURES.md`, one Supabase migration.

**Edited:** `index.html`, `src/App.tsx`, `src/components/gatekeeper/BrandManagementSection.tsx`, `src/components/gatekeeper/TribeGrid.tsx` (+ Hubs section in `Gatekeeper.tsx` / `GatekeeperSidebar.tsx`), `src/components/librarian/Librarian.tsx`, `src/components/librarian/LibraryProjects.tsx`, plus name-render sites listed above for badge insertion.

---

## One quick clarification

**Q1 — Brands & member_limit:** Brands today are owned by one `vip_brand` user (no follower-as-member table). Should "member_limit" on brands mean **followers** (`entity_follows` count) or just be skipped for brands? I'll default to **skip enforcement on brands, store the value only** unless you say "use followers".
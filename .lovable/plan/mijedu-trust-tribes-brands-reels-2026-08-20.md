# MIJEDU — Trust, Tribes, Brands, Reels

Delivered in the priority order you gave. Each phase is shippable on its own.

## Phase 0 — Fix existing build errors (blocking)

The project currently fails to typecheck; these must be fixed before any new work:

- `ControlTower.tsx`: `fetchData` references `fetchTribes`/`fetchBrands`/`fetchSettings` before they are declared — reorder the declarations.
- `TeamPanel.tsx` and `TribeReferralSection.tsx`: `entity_invites` inserts and `team_role` values don't match the generated Supabase types — align the insert payloads and cast the role to the enum union.


## Phase 1 — Dark mode consistency


- Sweep every screen, modal, sheet, dropdown and card for hardcoded light colors (`bg-white`, `#fff`, `text-black`, `bg-gray-*`) and replace them with semantic tokens (`bg-background`, `bg-card`, `text-foreground`, `border-border`).
- Known offenders to start with: Welcome, Auth, ProfilePage, SupportChat, RequestPending, ChatInterface, Librarian, StoryViewer/StoryTray, BannerCarousel, ID card components, marketing components, SupportInboxSection.
- Verify each fixed surface renders correctly in both light and dark themes.

## Phase 2 — Tribe feed restructure + verification

### Tribe feed
- Split the Tribe tab into two sub-views: **Announcements** (posts by tribe admins only) and **Community** (all member posts, chronological).
- Official posts keep a distinct treatment everywhere they appear (badge + accent border), reusing the existing "Official Update" styling.
- A sticky pinned strip at the top of the Tribe feed shows the latest 1–3 official announcements while scrolling.
- Only tribe admins can pin; hard cap of 3 pinned posts per tribe, enforced in the database.
- New notification category for tribe announcements, opt-in separately from general notifications.

### Verification (3 tiers)
- **Student**: submits student ID (number or photo) → reviewed by tribe admin or MIJEDU staff → green check badge; unlocks full tribe posting and Bwalo selling. Unverified users browse/follow with limited posting/selling.
- **Brand/Page**: submits name, category, contact → approval gives the green "Verified" badge, brand-tab posting and follow eligibility. Unverified sellers still list but rank lower and show no badge.
- **Tribe/Hub**: MIJEDU-only approval, distinct gold/crown marker separate from the other two.
- One admin review queue covering all three tiers with approve/reject and reason, extending the existing Gatekeeper/VerificationStation screens.

## Phase 3 — Brand follow + tribe profile pages

- Follow button on brand/shop pages using the existing follow system.
- The feed's **Brand** tab ranks followed-brand posts first (recency + engagement), while brands can still post to the Global Bwalo feed.
- Tribe pages become full profiles: cover photo, logo, bio, official links (website, admissions, socials), member count, verification badge, pinned announcements, optional Contacts/Departments list. All fields editable only by verified tribe admins.

## Phase 4 — Reels + Chat Rooms entry

- **Reels**: vertical short-video feed with snap scrolling, autoplay of the in-view clip, mute toggle, fire/comment/share actions. Default scope is followed tribes with a toggle for the global feed. Entry point nested in Explore plus a direct route.
- **Chat Rooms**: add an entry to the dropdown menu alongside "Simulator Hub" and "Admin Dashboard", opening the rooms list directly instead of requiring the originating post.

## Phase 5 — Polish

- View counts surfaced on official announcement posts for admins.
- Cross-tribe discovery in Explore: preview any university's tribe page before joining or following.

## Technical notes

- Schema additions (migrations, with RLS + grants):
  - `posts`: pinned flag already exists (`is_pinned`); add a trigger to enforce the 3-pin-per-tribe cap and an admin-only pin policy.
  - `tribes`: `cover_url`, `bio`, `links` (jsonb), `contacts` (jsonb).
  - `verification_requests`: `subject_type` (student | brand | tribe), `subject_id`, submitted payload, status, reviewer, reason — with policies letting owners insert/read their own and admins review within scope.
  - `posts`: `is_reel` flag (or reuse `media_type = 'video'` with a vertical flag) so Reels can query short videos.
  - Notification preferences: per-user category opt-ins including `tribe_announcement`.
- Verification badges: extend the existing `VerifiedBadge` component with `student` (green), `brand` (green), `tribe` (gold/crown) variants.
- Reels video playback uses `IntersectionObserver` with a single active `<video>` to keep memory low on Android/Capacitor.
- All new surfaces follow existing conventions: semantic tokens only, skeleton loaders, unique realtime channel names, 44px touch targets, safe-area padding.

# Mijedu — App Architecture & Features

A living reference for every core feature in the Mijedu Student Super-App, what it does, and how the frontend & backend cooperate. Keep this updated as new features ship.

## Stack

- **Frontend**: React 18 + Vite + TypeScript + Tailwind + shadcn/ui. Routing via `BrowserRouter` (web) / `HashRouter` (Capacitor).
- **Backend**: External Supabase project (`abgvndknznaensqcahls`) — Postgres + RLS, Auth, Storage, Realtime, Edge Functions (Deno).
- **AI**: Lovable AI Gateway (`LOVABLE_API_KEY`) for chat models; Gemini (`GEMINI_API_KEY`) for embeddings.
- **Mobile**: Single codebase ships to Vercel (web) and Capacitor Android (`com.mijedu.app`). PWA-installable in browsers.

---

## 1. Authentication & Roles

- **Frontend**: `AuthContext` wraps the app, exposes `user`, `profile`, `isAdmin`, `isSuperAdmin`, `isVipBrand`, `adminTribe`. Auth UI in `src/pages/Auth.tsx`. Email redirects respect `VITE_APP_URL`.
- **Backend**: Supabase Auth + `profiles` table (auto-created via `handle_new_user` trigger) + `user_roles` table with `app_role` enum (`user`, `tribe_admin`, `super_admin`, `vip_brand`).
- **Verification flow**: Students upload a student ID → admins approve in Verification Station / Gatekeeper. `profiles.is_verified` toggles route gating (`PendingVerificationOverlay`).

## 2. Society / Tribe / Following Feeds

- **Frontend**: `SocietyFeed.tsx`, `TribeFeed.tsx`, `Explore.tsx`, `PostCard.tsx`, `CreatePostModal.tsx`. Pull-to-refresh on Home & Bwalo. Skeletons for loading.
- **Backend**: `posts`, `post_reactions` (fire), `post_comments`, `post_views`, `post_reports`, `stories`, `entity_follows`. Realtime subscriptions on inserts/updates use unique timestamped channel names.

## 3. Rooms (Real-time chat)

- `Rooms.tsx` / `RoomChat.tsx` ↔ `rooms`, `room_messages`. `update_room_last_activity` trigger keeps rooms alive; `get_room_lifecycle_stats` powers Gatekeeper analytics.

## 4. Market & Brands

- **Pages**: `Market.tsx`, `BrandPage.tsx`, `BrandHub.tsx`, partner showcases.
- **Tables**: `brands`, `products`, `product_categories`, `product_views`, `product_clicks`, `banners` (`brand_user_id`), `promoted_posts`. Brand owners hold `vip_brand` role.

## 5. Notifications & Support

- `notifications` table feeds the bell + push notifications (FCM token in `profiles.push_token`).
- `support_threads` + `support_messages` power in-app support inbox; `bump_support_thread_activity` trigger updates timestamps and notifies the recipient.

## 6. AI Assistant — General Chat

- **Frontend**: `AIAssistant.tsx` → `ChatInterface.tsx`, `useAIChat.ts`. Server-sent stream rendered with markdown.
- **Edge function**: `supabase/functions/ai-chat/index.ts` proxies the Lovable AI Gateway (`google/gemini-2.5-flash`) with streaming. Returns 429/402 on rate / credit errors.

## 7. MIJEDU Librarian — Course Brains (RAG)

The Librarian is a per-course AI tutor backed by a shared document brain.

### Data model
- `library_courses` — one row per course brain (`tribe`, `program`, `year`, `semester`, `course_name`, `course_code`, `is_verified`, `member_limit`).
- `library_documents` — uploaded PDFs (`status: pending|ready|duplicate|failed`, `file_hash` dedupe, `summary`).
- `library_chunks` — text chunks + pgvector `embedding` per document/course.
- `user_library_courses` — which courses each user has in "My Projects".
- `hub_members` — capacity-tracking row; insert is gated by trigger `check_hub_population_limit`.
- `library_chats` / `library_messages` — saved chat history.

### Search → Add → Chat flow (`Librarian.tsx`)
1. **Search by code**: `ilike` on `library_courses.course_code`. 0 results → reveals "Create new course" form.
2. **Create**: posts to `librarian-courses` edge function which inserts and returns the new course.
3. **Add to My Projects**: writes both `hub_members` (capacity check fires) and `user_library_courses`.
4. Saved courses appear in `LibraryProjects.tsx`. "Open Chat" hands the course back to `Librarian` and opens chat directly.

### PDF ingestion (`librarian-ingest`)
- Browser uploads PDF to `course-documents` bucket → calls edge function with signed URL.
- Function downloads, extracts text, chunks (~1k tokens), generates embeddings via Gemini, inserts into `library_chunks`. Marks `library_documents.status = 'ready'`. Hash-based dedupe.

### RAG chat (`librarian-chat`)
- For each user query: embed query → call `match_library_chunks(course_id, embedding)` for top-k similarity → assemble grounded context with optional web reference snippets → stream answer back via Lovable AI Gateway. Citations stored in `library_messages.citations`.

## 8. Mijedu Verified Badge System

- Schema: `is_verified` boolean on `tribes`, `brands`, `library_courses`.
- Admin UI: `gatekeeper/VerifiedEntitiesSection.tsx` lists each entity type with a Switch toggle and "Member limit" input. Super-admin only.
- Display: `src/components/VerifiedBadge.tsx` renders a purple/pink gradient `BadgeCheck`. Used in `TribeCard`, `TribePage`, `BrandPage`, `Librarian`, `LibraryProjects`, and the admin panel itself.

## 9. Capacity & Population Control

- `member_limit INTEGER` (nullable = unlimited) on `tribes`, `brands`, `library_courses`.
- **Hubs**: `hub_members` table + `check_hub_population_limit` trigger blocks inserts when full. Frontend join in `Librarian.addToProjects`; remove path also deletes the `hub_members` row to free a seat.
- **Tribes**: `check_tribe_population_limit` trigger on `profiles.tribe_id` (BEFORE INSERT/UPDATE) raises a friendly error when the chosen tribe is full.
- **Brands**: `member_limit` is stored but not currently enforced (brands don't have a member relation today).
- Friendly toasts surface the message: *"This Tribe/Hub has reached its maximum capacity limit."*

## 10. PWA Install Prompt

- `public/manifest.json` + theme/meta tags wired in `index.html`.
- `src/components/PWAInstallPrompt.tsx` listens for `beforeinstallprompt`, shows a dismissible top banner ("Install Mijedu AI"), invokes the native prompt on click. Hidden in Capacitor and after a 14-day dismissal cookie. Mounted once in `App.tsx`.

## 11. Admin (Gatekeeper)

- `src/pages/Gatekeeper.tsx` — central admin hub gated by `isAdmin`. Sidebar (`GatekeeperSidebar.tsx`) routes to: Overview, User Control, Moderation, Support Inbox, Tribe Management, **Verified & Capacity**, Brand Centre, Banners, Student Shops, Activity, Feedback, Error Logs, Settings. Tribe admins see a strict subset scoped to their tribe.
- Errors logged via `errorLogger` → `error_logs` table → `ErrorLogsSection`.

## 12. Mobile / PWA Readiness

- `MobileAppShell` provides persistent bottom nav, safe-area padding, hardware back-button handling (`useBackButton`).
- `NetworkStatus` banner + React Query retries handle flaky connections.
- Image uploads compressed to ≤1200px before storage upload.

---

## Edge Functions

| Function | Purpose |
|---|---|
| `ai-chat` | Streaming general chat via Lovable AI Gateway |
| `librarian-chat` | Per-course RAG chat with web grounding |
| `librarian-courses` | Search + create `library_courses` rows |
| `librarian-ingest` | PDF → chunks → embeddings pipeline |

## Storage Buckets

`avatars`, `post-media`, `banners` (public); `course-documents`, `support-attachments` (private).

## Keeping this file fresh

When you add a new feature, table, edge function, or admin section: append it here and update the index above.

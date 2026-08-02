# Mijedu — Agent Guide

React 18 SPA (Vite + TypeScript + Tailwind + shadcn/ui) backed by Supabase (Postgres, Auth, Storage, Edge Functions), deployed to Vercel, wrapped with Capacitor for Android. Built with Lovable.dev.

---

## Commands

| Command | What it does |
|---------|-------------|
| `npm run dev` | Dev server on `::` port 8080, HMR overlay disabled |
| `npm run build` | Production build |
| `npm run build:dev` | Build with development mode |
| `npm run preview` | Preview production build locally |
| `npm test` | Vitest (jsdom), test files at `src/**/*.{test,spec}.{ts,tsx}` |
| `npm run test:watch` | Vitest watch mode |
| `npm run lint` | ESLint on all `**/*.{ts,tsx}` — `@typescript-eslint/no-unused-vars` is **off** |
| `npx cap sync android` | Sync Capacitor after web build |
| `npx cap add android` | Add Android platform |

CI: GitHub Action `.github/workflows/android.yml` builds APK on push to `main`.

---

## Code Organization

```
src/
├── pages/         # Route-level page components (one per route)
├── components/    # Reusable UI components
│   ├── ui/        # shadcn/ui primitives (button, dialog, input, card, etc.)
│   ├── ai/        # ChatInterface.tsx (General AI chat UI)
│   ├── librarian/ # Librarian.tsx, LibraryProjects.tsx (RAG course tutor)
│   ├── gatekeeper/# Admin panels (MemberCard, VerifiedEntitiesSection, etc.)
│   └── market/    # Brand/product showcase components
├── hooks/         # Custom React hooks (useAIChat, useEntityFollow, useCourses, etc.)
├── contexts/      # AuthContext, ViewAsContext, ProfileCardContext
├── lib/           # Utilities (cn, constants, realtime helpers, swrCache, yearTier)
├── utils/         # Standalone utilities (errorLogger, fetchWithBackoff, aiCache, pointsSystem)
├── integrations/  # Supabase client & types (from lovable)
└── test/          # Test setup + vitest files
```

---

## Architecture & Data Flow

### Routing
- **Web** (`window.location.protocol !== 'capacitor:'`): `BrowserRouter`
- **Capacitor**: `HashRouter` (webview can't parse URL hash callbacks)
- Routes gated by: `ProtectedRoute` (auth+verified), `AdminRoute` (tribe_admin/super_admin), `BrandRoute` (vip_brand), `AuthRoute` (redirects if already authed)
- Super admins bypass all gates. Queued users go to `/queue`.

### Auth
- `AuthContext` wraps entire app — exposes `user`, `profile`, `isAdmin`, `isSuperAdmin`, `isVipBrand`, `adminTribe`
- Supabase Auth with PKCE flow, `detectSessionInUrl: false` (Capacitor workaround). Auth callback / reset-password pages call `exchangeCodeForSession` explicitly.
- Roles stored in `user_roles` table with `app_role` enum: `user`, `tribe_admin`, `super_admin`, `vip_brand`
- Profiles auto-created via `handle_new_user` database trigger. `nickname` pulled from `raw_user_meta_data->>'nickname'`.

### Supabase Data Model (key tables)
- `profiles` — user identity, tribe membership, verification status
- `posts`, `post_reactions` (fires), `post_comments`, `post_views`, `post_reports`, `stories`
- `entity_follows` — polymorphic follows for `tribe|hub|brand|vendor`
- `rooms`, `room_messages` — real-time chat with `update_room_last_activity` trigger
- `brands`, `products`, `product_categories`, `banners`, `promoted_posts`
- `notifications`, `support_threads`, `support_messages`
- `error_logs` — fed by `errorLogger` on unhandled errors/promise rejections
- `library_courses`, `library_documents`, `library_chunks` (pgvector), `library_chats`, `library_messages` — Librarian RAG
- `chats`, `chat_messages` — persistent chat history (per the Lovable plan)

### Storage Buckets
- `avatars`, `post-media`, `banners` — public
- `course-documents`, `support-attachments` — private

### Real-time Subscriptions
- Always use **unique timestamped channel names** (see `uniqueChannelName` in `src/lib/realtime.ts`) to prevent "cannot add postgres_changes callbacks" crash
- Use `safeRemoveChannel(channel)` for cleanup (wraps in try/catch)
- Connection drop/recovery toasts are throttled to 10s intervals

### AI (Lovable Gateway)
- **General chat**: `supabase/functions/ai-chat` proxies to Lovable AI Gateway (`google/gemini-2.5-flash`)
- **Librarian (RAG)**: Per-course AI tutor. Ingest PDFs → chunks + Gemini embeddings → `match_library_chunks` pgvector RPC → `librarian-chat` edge function streams grounded answers
- Frontend AI hook: `useAIChat` (supports streaming, caching, course context, file attachments)
- Session cap: 3 queries per session, cache TTL 24h
- Edge functions served from Supabase, called via `fetch` with Bearer token

---

## Conventions & Patterns

### Imports
- `@/` alias maps to `src/`
- shadcn/ui imports: `@/components/ui/button`
- Hooks: `@/hooks/useX`
- Contexts: `@/contexts/XContext`
- Utils: `@/lib/utils` (`cn`), `@/utils/errorLogger`, `@/lib/realtime`

### Styling
- Tailwind CSS with CSS variables (HSL). shadcn/ui default style.
- Custom colors: `neon-purple`, `brand-orange`, `tier-y1/y2/y3/y4`
- Font: Sora (via `@fontsource/sora` + Google Fonts fallback)
- Purple/pink gradient accent palette

### API calls
- Supabase client is a singleton from `@/integrations/supabase/client`
- Network resilience: `fetchWithBackoff` (exponential backoff with jitter, retries on 429/5xx/network errors)
- `backoffFetch` wrapper for plain `fetch()` calls
- `@tanstack/react-query` configured with: retry=2, staleTime=5min, gcTime=10min
- Custom SWR cache (`src/lib/swrCache.ts`) with `purgeExpired` used in `App.tsx` startup

### Error handling
- `errorLogger` → `error_logs` table + global `error` / `unhandledrejection` listeners
- Fire-and-forget, never crashes the app
- Toast notifications use `sonner` (not the shadcn/ui toast) in most places, but `use-toast` legacy hook also exists

### Testing
- Vitest + jsdom + `@testing-library/react`
- Setup: `src/test/setup.ts` — configures `matchMedia` mock
- Test files next to source or in `src/test/`
- Playwright config exists (via `lovable-agent-playwright-config`) but no E2E tests yet

### Mobile
- Capacitor Android (app ID: `com.mijedu.app`)
- `MobileAppShell` provides bottom nav, safe-area padding
- `useBackButton` handles hardware back on Android
- `NetworkStatus` banner for flaky connections
- Image uploads compressed to ≤1200px before storage upload
- `PWAInstallPrompt` shows install banner (hidden in Capacitor, 14-day cookie dismissal)
- Capacitor server URL points to `https://mijedumw.pages.dev`

---

## Key Gotchas & Non-Obvious Facts

- **`import.meta.env.VITE_*`** env vars are embedded at build time from `.env` in the repo — no server-side env needed on Vercel for those, but Vercel project settings also have them.
- **Vercel SPA rewrite**: `vercel.json` rewrites all paths to `/index.html`
- **`--legacy-peer-deps`** is set via Vercel `NPM_FLAGS` env — local installs may need `npm install --legacy-peer-deps`
- **`noUnusedLocals`/`noUnusedParameters`/`strictNullChecks`** are all **false** in tsconfig. The codebase has many unused imports and params that would fail under strict mode.
- **`any`** types are used extensively — `noImplicitAny` is false.
- **Lovable-tagger** plugin (`componentTagger()`) is only imported/used in Vite config — it may cause issues outside Lovable environment. Not in vitest config.
- **`.aiconfig`** at root — used by Lovable AI, not a standard config file.
- **The `lovable-tagger` and `lovable-agent-playwright-config`** packages are devDependencies specific to the Lovable workflow.
- **`supabase` client in `.env`** has a hardcoded `VITE_SUPABASE_URL` and anon key — these are public (Supabase anon key is safe to expose).
- **Capacitor web server URL** (`capacitor.config.ts`) points to `https://mijedumw.pages.dev` — different from the Vercel URL `https://mijedu.vercel.app`. This is intentional (Cloudflare Pages for Capacitor, Vercel for web).
- **Router choice** is dynamic based on `window.location.protocol` — this runs once at module load, so it won't change during a session.
- **Verification is tracked by `profiles.is_verified`, not a `status` column** — `profiles` has no `status` column (verified against every migration touching `public.profiles`). Unverified users see only `/pending` and are blocked from the rest of the app client-side; a server-side write block (`can_write_content()` in migration `20260731210000`) enforces it in RLS too. The `(profile as any)?.status === 'queued'` checks in `App.tsx` are dead code.
- **AI rate/credit errors** return HTTP 429 or 402 from the edge function — the frontend surfaces these as specific messages, not generic errors.
- **Librarian chat** is one `chats` row per course (unique constraint), while general AI chat allows multiple sessions.
- **`library_messages`** (old per-document table) still exists but is not used for conversational history — the new `chats`/`chat_messages` tables are for persistent history.

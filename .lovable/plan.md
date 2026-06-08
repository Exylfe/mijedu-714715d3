## Scope

Six fixes. Gemini stays behind the existing `ai-chat` / `librarian-chat` edge functions (Lovable AI Gateway) so the API key is never exposed. The browser uses caching + exponential backoff against those edge endpoints.

---

### 1. Auth audit (light)
- Confirm `src/integrations/supabase/client.ts` already matches the spec — leave it.
- Grep for any `window.location.href = ...` / `window.location.replace` used for auth navigation; replace with `useNavigate`.
- Ensure `App.tsx` shows a single full-screen spinner while `AuthContext.isLoading` is true before any route renders. Add it if missing.

### 2. Reusable `fetchWithBackoff` utility
- Create `src/utils/fetchWithBackoff.ts` with the exact signature requested (4 retries, exp delay capped 16s, +jitter), plus an optional `onRetry(attempt)` callback so callers can toast "Retrying… (2/4)".
- Only retry on network errors and 5xx / 429. Do **not** retry on 4xx other than 429 (avoid wasting calls on auth/validation errors).

### 3. Librarian AI: client-side cache + backoff
- New `src/utils/aiCache.ts`:
  - Key = `lowercase(trim(query)).slice(0,100)` + courseId.
  - Stored in `localStorage` under `mijedu_ai_cache_v1` as `{ [key]: { query, answer, intent, timestamp } }`.
  - 24h TTL. Cap to ~50 entries (LRU evict).
  - `detectIntent(q)` returns one of: `homework_help | book_search | study_tips | exam_prep | general`.
- `src/components/librarian/Librarian.tsx`: before invoking the `librarian-chat` edge function, check cache → instant render. On miss, call edge function wrapped in `fetchWithBackoff`, then write to cache with detected intent.
- Same cache layer added to `src/hooks/useAIChat.ts` for the general Mijedu AI chat (only for non-streaming hit path; streaming responses are still cached after completion).

### 4. Fix Project Chat AI
- The "Projects" tab currently routes through `Librarian` once a project is opened. Verify `librarian-chat` edge function is wired and returns a stream.
- Add a clear system context line: "You are Mijedu's student project assistant…" — already partially set; tighten wording.
- Replace plain `fetch` in `Librarian.tsx` with `fetchWithBackoff`-wrapped call.
- Ensure typing indicator (3 dots) shows while `isStreaming === true` and no assistant message yet (already in `ChatInterface`; mirror in `Librarian`).
- Surface 402/429/5xx as friendly toasts ("AI is busy — retrying…", then final "Please try again in a moment").

### 5. Product sharing with referral
- New helper `src/lib/shareProduct.ts`:
  - Builds title/text/url per spec, URL = `https://mijedumw.pages.dev/product/{id}`.
  - Uses `navigator.share` (works in Android Capacitor webview); falls back to clipboard + sonner toast "Link copied!".
- Add a small Share icon button to:
  - `src/components/brand/BrandProducts.tsx` product cards.
  - `src/components/market/FeaturedPartnerProducts.tsx` cards.
  - `src/components/ProductDetailModal.tsx` header.
- Add a public route `/product/:id` (new `src/pages/ProductPage.tsx`) that fetches the product by id and renders `ProductDetailModal` content in standalone form, with sign-up CTA for logged-out viewers. Register it in `src/App.tsx` outside the auth gate.

### 6. Image upload fix
- Install `browser-image-compression`.
- Update `src/components/MediaUploader.tsx`:
  - `accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.gif"`.
  - Pipeline: HEIC→JPEG (existing `heic2any`) → `browser-image-compression` with `{ maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true, onProgress }` → upload via `fetchWithBackoff(() => supabase.storage.from(...).upload(...))`.
  - Progress toast updates while compressing; second toast while uploading.
  - On final failure show friendly toast with retry button.

### 7. Bonus stability fixes from error logs
- **LocalNotifications crash**: in `src/hooks/usePushNotifications.ts` (and any other call sites) guard with `Capacitor.isPluginAvailable('LocalNotifications')` before invoking; otherwise no-op. Remove any `.then()` against the plugin namespace itself.
- **Realtime "cannot add postgres_changes callbacks after subscribe()"**: audit `src/hooks/useNotifications.ts` and any other `supabase.channel(...)` users — chain `.on('postgres_changes', ...)` **before** `.subscribe()`. Fix the order where violated.

---

## Technical notes

- No new env vars. `LOVABLE_API_KEY` already configured for Gemini via the Lovable AI Gateway inside `librarian-chat` and `ai-chat`.
- `fetchWithBackoff` is generic (`<T>(fn: () => Promise<T>, opts?) => Promise<T>`); Supabase storage uploads are wrapped by passing a thunk that re-runs `.upload()`.
- Public `/product/:id` route uses anon RLS (products are publicly readable today per existing brand pages). No schema changes.
- No changes to `src/integrations/supabase/types.ts`.

## Files

**New:** `src/utils/fetchWithBackoff.ts`, `src/utils/aiCache.ts`, `src/lib/shareProduct.ts`, `src/pages/ProductPage.tsx`

**Edited:** `src/App.tsx`, `src/components/librarian/Librarian.tsx`, `src/hooks/useAIChat.ts`, `src/components/MediaUploader.tsx`, `src/components/brand/BrandProducts.tsx`, `src/components/market/FeaturedPartnerProducts.tsx`, `src/components/ProductDetailModal.tsx`, `src/hooks/usePushNotifications.ts`, `src/hooks/useNotifications.ts`

**Deps added:** `browser-image-compression`

## Out of scope
- Rewriting Supabase auth client (already matches spec).
- Switching AI to direct browser→Gemini (rejected for security).

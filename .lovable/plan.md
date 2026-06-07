# Capacitor Auth Persistence Fix

## Goal
Make the Android/Capacitor build reliably restore the Supabase session on app open and stop getting stuck on `/auth`, without breaking the existing web (Vercel/Pages) flow.

## Changes

### 1. `src/integrations/supabase/client.ts`
Make storage explicit and disable URL session detection (Capacitor cannot handle URL hash callbacks reliably inside the webview):

```ts
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: window.localStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
```

Note: `detectSessionInUrl: false` means email-confirm / magic-link / password-recovery links that hit the web build will no longer auto-parse the hash. We'll handle recovery explicitly in `ResetPassword` / `AuthCallback` by calling `supabase.auth.exchangeCodeForSession` (or `getSessionFromUrl`) on those routes only. Confirm this is acceptable before I edit those pages — see Question 1.

### 2. Auth state gate (already mostly in place)
`AuthContext` already:
- calls `getSession()` on mount
- awaits profile + role before flipping `isLoading` to false
- subscribes to `onAuthStateChange`

`App.tsx` route guards (`RootRedirect`, `ProtectedRoute`, `AuthRoute`) already render a spinner while `isLoading`. No structural change needed — I'll just verify the spinner shows on cold launch and that no route renders before `getSession()` resolves.

### 3. `src/pages/Auth.tsx` — remove the post-login polling hack
Current code polls `getSession()` up to 20 times after `signIn`, then calls `navigate('/')`. Replace with:
- `await signIn(...)`
- on success, `navigate('/', { replace: true })` immediately
- let `RootRedirect` + `onAuthStateChange` route the user once the context updates

No `window.location.*` redirects anywhere in the auth flow (already clean — only used for `window.location.origin` as a redirect-URL string, which is fine).

### 4. Hide Google OAuth on native
`Auth.tsx` has a `signInWithOAuth({ provider: 'google' })` button. OAuth popups don't work in the Capacitor webview. I'll wrap the button so it only renders when `Capacitor.isNativePlatform()` is false. Web users keep Google sign-in; Android users see email/password only.

### 5. Sanity checks
- Confirm `capacitor.config.ts` uses `androidScheme: 'https'` (already in memory).
- Confirm no other call sites use `window.location.href = ...` for auth redirects (`rg` shows only string-builders for `emailRedirectTo`, which is correct).

## Files touched
- `src/integrations/supabase/client.ts`
- `src/pages/Auth.tsx`
- (conditional, pending Q1) `src/pages/AuthCallback.tsx`, `src/pages/ResetPassword.tsx`

## Open question
1. With `detectSessionInUrl: false`, password-recovery and email-confirm links need explicit handling on `/reset-password` and `/auth/callback`. OK for me to update those two pages to call `exchangeCodeForSession` manually so web reset-password still works? (Recommended — otherwise web password reset breaks.)

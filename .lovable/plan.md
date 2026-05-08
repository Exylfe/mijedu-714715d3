# Growth Features Plan

Constants used across features:

- `SIGNUP_URL = "https://mijedumw.pages.dev/signup"`
- Add to `src/lib/constants.ts` (new file) so all four features share it.

---

## 1. Smart Share (PostCard)

File: `src/components/PostCard.tsx` — replace `handleShare` (lines 269–286).

Build a single payload combining the post body, the post URL, and a recruitment line + signup link:

```
{post.content}

— Shared from Mijedu by @{nickname}
Read more: {window.location.origin}/post/{post.id}

Join Mijedu (Malawi's student super-app):
https://mijedumw.pages.dev/signup
```

Behavior:

- If `navigator.share` exists → share `{ title, text: payload, url: SIGNUP_URL }`.
- Else → `navigator.clipboard.writeText(payload)` and toast "Post + signup link copied!".
- Wrap in try/catch; ignore `AbortError`.

No other PostCard logic changes.

---

## 2. Bwalo Market — WhatsApp Pre-filled Message

File: `src/components/ProductDetailModal.tsx` — update `handleWhatsAppContact` (lines 68–82).

Logic:

1. Build message: `I am a MIJEDU customer interested in {product.title}.`
2. Determine target number:
  - If `product.buy_link` already contains `wa.me/` or `api.whatsapp.com`, extract the phone digits from the URL and rebuild as `https://wa.me/{digits}?text={encoded message}`.
  - Else if seller's profile has `whatsapp_number` (already on `profiles`), use that.
  - Else fall back to existing behavior (open `buy_link` or toast).
3. `window.open(url, '_blank')` and keep existing `trackClick('whatsapp')`.

No DB changes; `whatsapp_number` already exists on profiles.

---

## 3. Post-Approval Terms & Conditions Modal

### Database (one migration)

Add nullable column `terms_accepted_at TIMESTAMPTZ` to `public.profiles`. No RLS change needed (existing self-update policy covers it).

### Component

New file: `src/components/TermsModal.tsx`

- Non-dismissible `Dialog` (no close button, no outside-click close).
- Scrollable terms body (concise Mijedu T&Cs copy — community conduct, data use per Malawi DPA, account suspension rules).
- Single primary button "I Agree" → updates `profiles.terms_accepted_at = now()` for current user, then calls `refreshProfile()` and closes.

### Mounting

In `src/App.tsx` (or `MobileAppShell.tsx` — whichever wraps authenticated routes), render `<TermsModal />` once. It self-decides via `useAuth()`:

- Show only when `user && profile && profile.is_verified === true && !profile.terms_accepted_at`.
- That guarantees it appears the first time after admin approval (because `is_verified` flips true at approval) and never again.

---

## 4. Invite Students Button

Shared helper `src/lib/invite.ts`:

```
export async function shareInvite(nickname?: string) {
  const msg = `Hey! I'm using Mijedu — Malawi's student super-app for tribes, the Bwalo Market, and AI study help. Join me:\nhttps://mijedumw.pages.dev/signup`;
  if (navigator.share) { try { await navigator.share({ title: 'Join me on Mijedu', text: msg, url: SIGNUP_URL }); return; } catch {} }
  await navigator.clipboard.writeText(msg);
  toast.success('Invite message copied!');
}
```

Placements:

- `src/components/AppSidebar.tsx`: new `<Button>` "Invite Students" with `UserPlus` icon, placed above the "About Mijedu" entry. onClick → `shareInvite(profile?.nickname)` then `setOpen(false)`.
- `src/pages/ProfilePage.tsx`: only on the current user's own profile, render a secondary `Button` "Invite Students" near the existing action buttons.

&nbsp;

&nbsp;

5. I am getting a crash in my webapp on mobile with the error message: 'cannot add postgres_changes callbacks for realtime...'This seems to be a connection handling issue with Supabase Realtime. Please perform the following fixes:Resilient Connections: Update the Supabase client logic to properly handle mobile lifecycle events. Ensure that when the app is resumed or the tab becomes active, it checks if the Realtime channel is still connected and re-subscribes if necessary.Auth Guard: Ensure that postgres_changes subscriptions only attempt to initialize after the user session is confirmed as active to avoid RLS permission errors during page load.Cleanup: Make sure all Realtime channels are properly unsubscribed when components unmount to prevent duplicate 'callback' errors.Error Handling: Improve the 'Something went wrong' UI to automatically attempt a silent reconnection before showing the full-screen error to the user."

---

## Technical Notes

- All copy text uses plain strings (no i18n in project).
- No new dependencies.
- `lucide-react` already provides `Share2`, `UserPlus`, `MessageCircle`.
- Supabase types regenerate after the migration adds `terms_accepted_at`; `refreshProfile()` already re-reads the row so the modal disappears immediately after agreement.
- Files touched: `src/lib/constants.ts` (new), `src/lib/invite.ts` (new), `src/components/TermsModal.tsx` (new), `src/components/PostCard.tsx`, `src/components/ProductDetailModal.tsx`, `src/components/AppSidebar.tsx`, `src/pages/ProfilePage.tsx`, `src/App.tsx`, plus one Supabase migration.
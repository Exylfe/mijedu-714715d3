## Plan

### 1. Fix the Realtime crash across the app
- Audit every `.subscribe()` call in the app and standardize them behind a safe pattern.
- Ensure each subscription:
  - runs only inside `useEffect`
  - waits for a confirmed session/user before subscribing
  - uses a unique channel name
  - wraps subscribe/init in `try/catch`
  - always calls `supabase.removeChannel(channel)` on cleanup
- Add a small shared helper for Realtime lifecycle handling so the same guard/cleanup/toast logic is reused everywhere.
- Keep the existing mobile resume/tab-focus reconnect behavior, but make it reusable for chat and notification pages too.

### 2. Upgrade Room Chat to a WhatsApp-style experience
- Redesign `RoomChat` bubbles for a cleaner messaging layout with:
  - right/left aligned bubbles
  - inline timestamps
  - sent/delivered indicators for the sender
  - grouped consecutive messages for a more polished feel
- Add optimistic sending so a new message appears instantly before Supabase confirms it.
- Deduplicate optimistic messages against the Realtime echo so users do not see duplicates.
- Add failed-message state with retry support.
- Add a typing indicator using Supabase Realtime broadcast/presence-style events for the active room.
- Use public-safe identity in chat: nickname + deterministic random avatar/icon only, never email or real name.

### 3. Add theme support properly
- Wire a real theme provider using the existing `next-themes` dependency.
- Add a Light / Dark / System toggle, defaulting to System.
- Place the toggle where users can actually find it quickly: Settings and Sidebar.
- Update chat colors to use semantic tokens so the UI looks polished in both themes.
- Correct the current dark theme token setup in `index.css`, since it is effectively still using light colors right now.

### 4. Improve visible error handling
- Show toast notifications when:
  - a message fails to send
  - the Realtime connection drops
  - the connection recovers
- Throttle connection toasts so users do not get spammed during reconnect loops.
- Keep the full-screen error boundary as a fallback, but reduce the chance users ever reach it by catching Realtime failures earlier.

## Technical details
- Main files likely to change:
  - `src/pages/RoomChat.tsx`
  - `src/contexts/AuthContext.tsx`
  - `src/App.tsx`
  - `src/index.css`
  - `src/pages/Settings.tsx`
  - `src/components/AppSidebar.tsx`
  - all Realtime subscription files found in the audit (`Rooms`, `SupportChat`, `useNotifications`, feed/comment/story/banner hooks, etc.)
- New shared utilities/components likely to be added:
  - Realtime helper for safe subscribe/remove/reconnect/toasts
  - Theme context/provider wrapper
  - Theme toggle component
  - small chat identity helper for deterministic avatar generation if needed
- No database migration is required for this scope unless we decide to persist typing or delivery metadata server-side. The planned version keeps those client-driven.

## Expected result
- The `cannot add 'postgres_changes' callbacks` crash is removed.
- Chat feels instant and safer for students.
- Users can switch theme cleanly, with system preference respected by default.
- Users get clear feedback when messaging or connection problems happen.
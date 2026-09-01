# First-Time Onboarding Tutorial

A short, swipeable 6-screen tutorial that runs once, right after a new user first signs in, before they land on the Feed.

## Flow

1. User signs up and lands in the app (verified/active).
2. If their profile has not completed onboarding, a full-screen overlay takes over.
3. They swipe/tap through 6 screens; "Skip" is always visible; dots show progress.
4. Completing or skipping marks onboarding done in the database — it never reappears automatically.
5. Settings gets a "Replay Tutorial" button to view it again on demand.

## Screens

1. Welcome — "Welcome to MIJEDU — your campus, online."
2. Your Tribe — your university's private space for announcements, notes and student talk.
3. Bwalo Market — buy and sell safely with verified students on your campus.
4. AI Tutor — upload course documents and ask questions; note the 3 free questions per day.
5. Reels & Chat Rooms — where short videos and live rooms live.
6. First action — single CTA: "Add your Student ID" if the user has no student ID on file, otherwise "Join Your Tribe" (routes to their tribe / Explore). A quiet "Maybe later" closes to the Feed.

## Design

Dark theme with existing purple/pink gradient tokens, one icon + headline + one or two lines per screen, framer-motion slide transitions, drag-to-swipe on touch, safe-area padding, 44px touch targets. No new colors — semantic tokens only.

## Technical notes

- Database: add `has_completed_onboarding boolean not null default false` to `public.profiles` (migration). No new table, no policy changes needed — users already update their own profile row.
- `PROFILE_COLUMNS` in `src/contexts/AuthContext.tsx` gains the new column so the flag is available app-wide; a `refreshProfile` call after completion keeps state in sync.
- New `src/components/onboarding/OnboardingTutorial.tsx` (screens + overlay) rendered inside the authenticated shell area in `src/App.tsx`, next to the existing `OnboardingNotification`. It only mounts for authenticated, verified users with the flag false, so it does not touch routing or the bottom nav.
- Existing `OnboardingNotification` "Welcome to Mijedu" popup is suppressed while the tutorial is showing so the two do not overlap.
- Settings (`src/pages/Settings.tsx`) gets a "Replay Tutorial" button that opens the same component in a local, non-persisting mode (does not reset the database flag).

&nbsp;

can you make sure the app obeys the phone navigation 
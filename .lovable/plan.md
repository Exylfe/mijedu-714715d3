# Audit, Fix & Polish — Mijedu

## What I verified before writing this

- `profiles` no longer has table-level read permission for logged-in users; only a hand-picked list of columns is readable (private fields like student ID number, ID photo, full name, faculty, program, push token and verification code are excluded). Confirmed directly against the database.
- Because of that, any query that asks for *all* profile columns fails outright. `AuthContext` still does exactly that (`select('*')`), so the signed-in user's profile can silently come back empty app-wide. This is a real, confirmed defect left by the previous change.
- Row-level access rules on `profiles` allow any signed-in user to read rows; privacy of the ID number is enforced purely by the column permissions plus admin-only lookup functions. That part is structurally sound, but leak paths still need checking.
- Posting and stories are gated by a `can_write_content()` rule that only requires a profile row to exist — no ID-upload requirement remains in that rule. Whether something else still throws P0001 needs a live reproduction.
- Explore counts profiles with a plain count query (works). The admin dashboard fetches a page of profile columns and derives every number from that page — so its "totals" are page-size numbers, not real totals, and it shows 0 whenever that fetch returns nothing.

## Task 1 — Audit of the previous agent's work

1. Reproduce in a real browser session: sign up a fresh account, confirm it activates with no ID gate, then create a post and a story and capture the exact error if any fires.
2. Trace any P0001 to its source (trigger or access rule) and fix the cause. Also sweep for storage-upload rules that still expect an ID document.
3. Sweep the UI for leftover ID-verification gates and copy (pending/verification screens, verification queue, signup steps) and remove or reword what no longer applies.
4. Privacy check on the ID number: enumerate every place profiles are read (public profile, search, explore, member lists, leaderboards, exports) and confirm none can surface it; confirm the admin lookup helpers refuse tribe admins outside their own tribe.
5. Fix the confirmed `select('*')` profile fetch to request only readable columns, and have the student's own private fields come from the existing self-only helper.

## Task 2 — Admin dashboard / user management showing zeros

Root cause is not yet proven, so step one is to observe the actual failure:

1. Load the Gatekeeper screen with a super-admin session and capture the network response and error for the members query. The leading suspect is a permission error caused by the narrowed column permissions (same class of bug as `select('*')`), possibly via a related query on the same screen.
2. Fix whatever the response shows, then restructure how the numbers are produced:
   - Pending / Verified / Total Users become real database count queries, not counts of the 20 rows currently on screen.
   - Flagged keeps its existing count query.
   - The member list keeps its paging, but the All / Pending / Verified tab counts come from the same count queries so they agree with Explore.
   - Tribe admins get the same counts scoped to their own tribe; super admins see everything.
3. Define the dashboard meaning of the status words now that ID verification is gone: **Verified** = active, in-good-standing accounts; **Pending** = accounts awaiting admin approval; both driven by the account status the app actually writes today. Any account state that no longer gets set will be surfaced in the report rather than silently mapped.
4. Re-check the numbers against Explore (currently 14 colleges / 26 students, 26 verified) and confirm they match.

## Task 3 — Welcome page redesign

Keep the existing route and the existing dark purple/magenta token set from the app's stylesheet — no new palette. Rebuild the page as an art-directed layout rather than a stack of identical feature boxes:

- Opening: logo, one strong line of positioning, and live community numbers pulled from the same count source used by Explore.
- Verified student network — trust and identity as the lead idea, with the tribe/campus structure shown, not just described.
- AI tutor — given the most visual weight, presented as a study companion: explanations, coursework help, course-aware answers from uploaded material.
- Bwalo Market — student-run stalls and partner brands.
- Post-to-chat — a post becoming a live conversation, shown as a small sequence rather than an icon.
- Additional genuinely-built features only after re-checking the Feed, Tribe, Explore and Rooms code (e.g. stories, rooms, leaderboard/points) — nothing invented.

Layout direction: alternating sides, asymmetric two-column blocks, one full-bleed feature moment, deliberate type scale contrast, soft rounded surfaces with layered depth. Motion limited to scroll-reveal and hover, mobile-first, single-column with the same hierarchy on small screens.

Primary call to action routes to the log-in page.

## Task 4 — Cleanup

Walk the main routes in a real browser, collect console errors and warnings, and fix them (including any React key/prop and duplicate-subscription warnings). Report anything that needs a dashboard-only change instead of code.

## Deliverable

A written summary organised by task: what was already broken, what changed, and anything intentionally left alone.

## Technical notes

- Profile reads move to explicit column lists everywhere; private fields stay behind the self-only and admin-only database functions.
- Dashboard counts use head-only count queries per status, replacing derived array lengths.
- No new database tables. Permission changes, if the audit shows they are needed, will be additive grants on already-public columns — the private columns stay unreadable.

# Task: Remove roster upload feature + fix dark-mode menu contrast bug

## 1. Remove "Tribe Gate — Student Roster" upload feature entirely

**Context:** This was the pre-approved student roster system (upload a `.csv`/`.xlsx` of `student_id_number` + `full_name` per Faculty/Program/Academic Year, so signups could be verified against a known list in advance). This is no longer wanted — the product decision now is that Format Masks (ID pattern validation) is the only ID-format check needed; there's no pre-approved roster concept anymore.

**Bug also present:** This roster upload UI is currently showing up under **Tribe Admin Hub for MIKOZI**, which is a Media Hub, not a tribe with students. It should never have applied there even if the feature were being kept — Media Hubs don't have students/rosters at all.

**Fix — remove completely, not just hide:**
- Remove the "Roster" tab from the Tribe Admin Hub tab bar (`Members | Roster | Mod | Cast | Stats` → drop `Roster`).
- Remove the underlying component/page (likely `tribe-admin/RosterUploader.tsx` — this was also one of the biggest `no-explicit-any` offenders at 11 errors, so deleting it clears that debt too).
- Remove the upload/publish logic, the `student_id_number`/`full_name` file-parsing code, and the "Recent roster entries" list/counter.
- Search the DB schema for any table(s) backing this feature (e.g. a `tribe_roster` or `approved_students` table) — confirm with the user whether to drop it or just stop writing to it, since dropping means losing any data already uploaded. **Do not drop the table without explicit confirmation** — flag what you find and ask first.
- Search the codebase for any remaining references to this feature (imports, route guards, RLS policies referencing the roster table) and remove those too.
- Confirm the "Roster" tab does not appear for **any** entity type — tribe or media — after the fix, not just for MIKOZI specifically.

## 2. Dark-mode contrast bug — profile dropdown menu

**Symptom (see screenshot):** The dropdown menu that appears from the profile/more-options icon (showing "Simulator Hub", "Admin Dashboard", "Sign Out") renders with a **white background while the app is in dark mode**, but the text color has switched to white/light as if it expected a dark background — result is white text on white background, unreadable except where it happens to have enough contrast (e.g. the colored icon-adjacent text like "Sign Out" in red still shows because color, not the white/gray labels).

**Likely cause:** This menu component is probably not correctly consuming the app's dark-mode theme context/CSS variables — it may have a hardcoded light background, or it's reading the text color from a dark-mode variable while the background falls back to a default/light one. Classic case of a component not being wired into the same theme provider as the rest of the app.

**Fix steps:**
1. Locate the dropdown/menu component used for this profile menu (find via the visible labels: "Simulator Hub", "Admin Dashboard", "Sign Out").
2. Check how it sources its background and text colors — compare against a working dark-mode component elsewhere in the app (e.g. the Gatekeeper sidebar shown in earlier screenshots, which renders correctly in dark mode) to see what pattern it uses (CSS variable, Tailwind dark: class, theme context, etc.) and align this menu to the same pattern.
3. Test in both light mode and dark mode after the fix — confirm text stays readable in both, not just dark mode (don't fix one and break the other).
4. Check if this same component/menu is reused anywhere else in the app (e.g. is this a shared dropdown/menu primitive used elsewhere?) — if so, the fix should be applied at the shared component level, not per-instance, and every place it's used should be visually spot-checked after the fix.

---

## Reporting

For both fixes:
- List files changed/removed.
- For the roster removal: confirm whether a DB table was found, and if so, wait for explicit go-ahead before dropping it.
- For the dark-mode fix: confirm tested in both light and dark mode, and note if the same component is used elsewhere in the app.

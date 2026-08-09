# Gatekeeper Admin Sidebar — Cleanup & Reorganization

Three changes: remove a dead feature, fix a scoping bug, and restructure navigation into grouped sections.

---

## 1. Remove "Corporate Whitelist" entirely

No longer needed — decommission fully, don't just hide it.

- Remove the sidebar menu item.
- Remove the route/page component (`gatekeeper/CorporateWhitelistSection.tsx` — this was also one of the biggest `no-explicit-any` offenders at 14 errors, so deleting it removes that debt for free).
- Search the codebase for any other references (imports, links, RLS policies, DB tables/columns that only existed to support this feature) and remove those too — don't leave orphaned backend structures.
- Confirm no other page links to this route; redirect or 404 gracefully if anything external still points to it.

## 2. Fix "Format Masks" — scope bug

**What it's for (confirmed):** Format Masks lets super_admin define student ID number patterns (e.g. `FGSS`, using `X` for letters / `#` for digits) **per college/tribe**, so the system can validate that a student's entered ID matches their college's real format.

**Bug:** The "College" dropdown in this screen currently lists **all entities**, including Media Hubs (e.g. "MIKOZI" appears as a selectable option in the screenshot). This is wrong — Media Hubs and Brand entities don't have student IDs at all, so they should never be selectable here.

**Fix:**
- The College dropdown on this screen should be filtered to **tribes/universities only** — same filtering rule already applied to the Student signup tribe dropdown (per the earlier signup-form fix: exclude "Media & Influencer Hubs" and "Corporate Brands" sections from anything meant to be a university list).
- Reuse the same data source/query used for the Student signup tribe dropdown if possible, rather than maintaining two separate "list of tribes" queries that could drift out of sync.
- Audit: check if any format masks were already accidentally created against a Media/Brand entity_id due to this bug — if so, flag them for the user to review/delete, don't silently auto-delete.

## 3. Reorganize sidebar into grouped sections

Current structure is a flat list under "Dashboard" and "Tools" — 20 items, no sub-grouping, and two confusing near-duplicate labels ("Verification Station" vs "Verified & Capacity", "Overview" vs "Executive Console"). Restructure into labeled groups. Suggested grouping below — keep existing routes/components as-is, this is a navigation/menu-structure change only, not a rebuild of the pages themselves.

```
DASHBOARD
  Overview

PEOPLE
  User Control
  Verification Station
  Verified & Capacity
  ID Lookup

COMMUNITY
  Tribe Referrals
  Tribe Management
  Moderation Queue
  Post Management

COMMERCE
  Applications          ← NEW, see below
  Brand Centre
  Student Shops
  Banners & Ads

PLATFORM
  Executive Console
  Format Masks
  Admin Roster          ← NEW, see below
  Settings

SUPPORT
  Support Inbox
  Feedback
  Error Logs

TOOLS
  Simulator Lab
```

Notes on the reshuffle:
- **"Verification Station" and "Verified & Capacity"** are kept as separate items since they were both present before — but confirm with the user whether these are actually two different features or the same thing under two names. If they turn out to be duplicates, consolidate into one.
- **"Overview" and "Executive Console"** likewise — verify these aren't redundant before finalizing. If Executive Console is really "the real dashboard" and Overview is a lighter summary, keep both but consider renaming one for clarity (e.g. Overview → "Quick Stats").

## 4. Two new sidebar items required by earlier work (currently missing)

These features were speced in the roles/teams implementation doc but have no menu entry yet — without this, they're effectively invisible to the super_admin even once built.

- **Applications** (place under Commerce) — the pending Brand/Media `entity_application` review queue. Shows applicant email + `entity_application_name`, with Approve/Reject actions (calls `promote_entity_application`).
- **Admin Roster** (place under Platform) — visible/usable only when `profiles.is_platform_owner = true` for the logged-in user. Lists current super_admins, allows the owner to invite/remove them. Non-owner super_admins should either not see this item at all, or see it in a read-only state — confirm which behavior is wanted before building.

---

## Out of scope

- No visual/styling redesign of the sidebar itself (colors, icons, spacing) — structure and content only.
- No changes to the underlying page components for existing items, only the menu grouping and the two new entries.

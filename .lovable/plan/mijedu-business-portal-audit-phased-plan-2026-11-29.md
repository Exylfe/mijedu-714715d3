# MIJEDU Business Portal — Audit & Phased Plan

## 1. Audit summary (from the live code and database)

**Already exists and will be reused**
- Business identity: `brands` table (7 approved brands), `pages` table for media houses, `entity_members` team roles (owner/admin/editor/viewer) and `entity_invites`.
- Signup path: Brand/Media applications land as `brand_pending` / `media_pending` and are approved by a super admin through `promote_entity_application` (gives the `vip_brand` / `media_house` role).
- Roles: `user_roles` with `super_admin`, `tribe_admin`, `vip_brand`, `media_house`, plus `BrandRoute` / `AdminRoute` guards.
- Advertising pieces: `banners` (with `brand_user_id`, status, expiry) shown via `BannerCarousel` / `FeaturedAdBanner`, and `promoted_posts`. Both have 0 rows today.
- Brand tools: `BrandHub`, `BusinessDashboard` (products and promoted posts), `TeamPanel`, product views and clicks tracking.
- Admin: `Gatekeeper`, `ExecutiveConsole`, `admin_action_logs` for auditing, `verification_requests`, notifications, support chat.
- Private storage pattern (`student-ids`, `support-attachments`) to copy for contracts.

**Exists but needs changes**
- `brands`: missing company/legal name, industry, contact person, phone, address, socials, registration number and the six business statuses.
- `banners` / `promoted_posts`: need to link to an approved campaign so nothing goes live without admin approval.
- `BusinessDashboard` + `BrandHub`: two overlapping brand screens. They get merged into one Business Portal shell, keeping their product and team features.
- Gatekeeper / Executive Console: get a new "Business" admin section.

**Missing completely**
Partnership plans and memberships, ad products/inventory, exclusivity rules, campaigns, quotations, campus events, invoices and payments, contracts, ad impression tracking, revenue-share policies and student earnings.

**Payments:** there is no payment gateway in the project. Phase 6 uses manual payments that an admin confirms. A real gateway can be added later.

**Mock content:** `DemoBrandPartners` and the `/market/azure-finance`, `verde-network`, `beacon-bank` demo pages show sample brands. They aren't touched here, and the portal never shows sample numbers as real ones.

## 2. Portal structure

```text
/business  (Business Portal shell: sidebar on desktop, bottom sheet menu on mobile)
  overview | profile | partnership | marketplace | campaigns | campaigns/:id
  sponsorships | events | analytics | billing | contracts | notifications | support
/gatekeeper → new "Business" tab (super admins)
  businesses | plans | ad products & inventory | exclusivity | campaigns & quotes
  events | invoices & payments | contracts | revenue share | commercial reports
```

Access rules:
- Any brand or media account can open the portal and fill in its profile.
- Commercial actions (marketplace requests, campaigns, events) unlock only at `verified`. Partner-only products unlock at `active_partner`.
- These checks are enforced in the database, not only in the screens.

## 3. Phases (built in order, existing features rechecked after each)

1. **Audit:** done (above).
2. **Business identity and access:** extend `brands` with the profile fields and `business_status`. Add a profile form and logo upload. Submitting for verification creates a `verification_requests` row. Admins can verify, reject or suspend, with each action written to `admin_action_logs`. Build the portal shell and navigation and fold `BusinessDashboard` into it. Media houses (`pages`) map to the same portal through a shared view.
3. **Partnerships and contracts:** admin-managed `partnership_plans` (joining fee, recurring fee, duration, benefits, discount %, renewal terms) and `partnerships` (application → approved → active → expired). Add `contracts` with private document upload, signatory names, dates and status. Signing means uploading the signed document, which an admin then confirms. There is no e-signature.
4. **Marketplace:** admin-managed `ad_products` (type, price or "quote required", duration, eligibility, partner-only flag, capacity), `ad_inventory_slots` (product, tribe/target, period, capacity) and `exclusivity_agreements` (category, scope, period, contract link, admin approver). Booking checks free capacity and any active exclusivity. Several brands from one industry can run at the same time unless an approved exclusivity says otherwise.
5. **Campaigns and events:** campaign proposals with all the requested fields and the 12 statuses, target tribes, materials in a private bucket and admin review notes. Admins issue `quotations` (line items and validity) that the business can accept or decline. Approved campaigns create or activate the linked `banners` / `promoted_posts`. Add `campus_event_requests` with their own statuses. Add a tracking page per campaign.
6. **Commercial infrastructure:** `invoices` (from partnership fees or accepted quotes), `payments` (manual method and reference, admin-confirmed, reconciliation), balances and printable receipts. Add `revenue_share_policies` (gross, operating cost %, student pool %, MIJEDU %), `campaign_reward_allocations` and `creator_earnings` (pending/approved/paid, with an adjustment log). These stay switched off: nothing pays out until an admin enables a policy.
7. **Security and performance:** row-access tests with two brands, a student, a campus admin and a super admin. Indexes, audit log review and a regression check of the student app.

## 4. Analytics

- New `ad_events` table (impression/view/click, campaign, placement, viewer tribe, day bucket), written only through a server-side function. The function removes duplicates per user, campaign, placement and day, and caps requests per user per minute.
- Engagement comes from existing reactions, comments, views and product clicks on the linked content.
- University breakdowns are hidden when there are fewer than 10 unique viewers.
- Empty states say "No data yet". No made-up figures.

## 5. Technical details

- **Migrations:** only additions. No column is dropped or renamed and no existing data is rewritten. The new `brands` columns are nullable or have defaults, and existing approved brands are set to `verified`.
- **New enums:** `business_status`, `campaign_status`, `event_status`, `invoice_status`, `partnership_status`, `contract_status`.
- **Row access:** every new table gets grants, row-level security, and owner/member policies using `is_entity_member` / `is_entity_team_owner_or_admin`. Super admins get full access. Students have no access to private commercial tables. Public read is allowed only for active plans and ad products.
- **Admin-only writes** go through SECURITY DEFINER functions: approve campaign, issue quote, confirm payment, approve exclusivity, set status. Each one checks `is_super_admin`, writes to `admin_action_logs`, and loses anon execute rights.
- **Triggers** block businesses from changing status, price or approval fields themselves.
- **Storage:** new private buckets `business-contracts` and `campaign-materials`, with folders per brand, membership-based policies and signed URLs. Logos reuse the public `avatars`/`banners` buckets. `validate_storage_upload` is extended for the new buckets.
- **Edge function:** `track-ad-event` (validates the session, removes duplicates, rate-limits). Admin approvals go through database functions, not edge functions.
- **Indexes** on (brand_id, status), (campaign_id, created_at), (status, period) and the ad events unique day key.
- **Realtime:** none added. Lists refresh with React Query.
- **Frontend:** `src/pages/business/*` and `src/components/business/*`, built with the existing design tokens, Sora, and the white/purple flat style. Data tables use the existing `table` UI component and charts use recharts.

## 6. After each phase you'll get
The components, migrations, row-access changes, reused features, edge functions, security notes, tests run and remaining work, as requested.

## Optional ideas
- Online mobile-money gateway (e.g. PayChangu) once you choose a provider.
- Validated e-signature provider.

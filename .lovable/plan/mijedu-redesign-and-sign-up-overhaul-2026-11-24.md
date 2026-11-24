# MIJEDU Redesign and Sign-up Overhaul

## What the audit found
- Account types today (kept exactly, none added or removed): **Student**, **Brand**, **Media Hub**. All three sign up on the `/portal` page through tabs.
- Student sign-up fields: email, password, nickname, college (tribes of type college), year of study, optional Student ID (checked against the college's ID format and for duplicates).
- Brand / Media Hub sign-up fields: email, password, organisation or hub name. The account lands in a pending state until a super admin approves it (`/entity-pending`). Brands can also be limited to a required email domain.
- Sign-in is already one shared form for everyone. Roles come from the `user_roles` table (user, tribe_admin, super_admin, vip_brand, media_house), checked on the server. Protected and admin-only pages already exist.
- `/welcome` is the current public landing page. `/` sends visitors where they belong.

## Phase 1: New look (white and purple)
- Replace the colour settings with the new palette: primary #7041C6, deep #4B278E, light #F2ECFC, white background, secondary background #F8F7FA, text #211B2B and #77717F. Dark mode gets matching values.
- Keep the Sora font, because it is a saved brand choice. Update the saved design memory: the white-based look replaces the purple/pink gradients.
- Remove glass effects, background blur, glows and heavy gradients across the app. Use flat cards with thin borders and light shadows.
- Restyle the shared buttons, text boxes, cards, pop-ups, dropdowns, progress bars, alerts, loading placeholders, top bar and bottom bar so every page picks up the new look.

## Phase 2: Sign-in and Create Account
- **Start screen** (`/portal`): logo, plus "Sign In" and "Create Account" buttons.
- **Sign In**: keep the current sign-in method (email, or the identifier it already accepts), show/hide password, forgot password, and a link to Create Account. After sign-in, the user goes to the right place based on their role from the server:
  - super admin → Gatekeeper
  - tribe admin → their tribe admin hub
  - approved brand → Brand Hub
  - approved media hub → Page Hub
  - pending application → waiting screen
  - student → Feed (or onboarding the first time)
- **Choose an account type**: three selectable cards (Student, Brand, Media Hub), each with an icon, a title and one line of explanation.
- **Step-by-step sign-up** on one page, with "Step X of Y", a progress bar, Back and Continue buttons, checks on every step, and answers kept when you go back:
  - Student (5 steps): About you (nickname) → College → Year of study → Student ID (optional, format checked right away) → Email and password, then review and create.
  - Brand (3 steps): Organisation name → Email (checked against the required domain, if one is set) and password → Review → pending approval screen.
  - Media Hub (3 steps): Hub name → Email and password → Review → pending approval screen.
- The account is created only on the final step. The button locks while it is sending, so you cannot submit twice. Success and "check your email" messages stay as they work today.

## Phase 3: Public landing page
- Rebuild `/welcome` with: a top bar (Home, Features, About, For Brands, Sign In, Create Account), the main banner with an app preview, and sections for Tribes, Learning (AI Tutor and course library), Bwalo, Opportunities and Brands, a closing call to action, and a footer (links, contact, social media, Terms and Privacy).
- Images are compressed and load only when you scroll to them.

## Phase 4: Speed and access checks
- Strip expensive effects in the app frame, feed cards and bottom bar. Trim animations to short fades.
- Check that each restricted page re-checks the role on the server. Typing a URL or changing browser data must never unlock another account type.

## Phase 5: Testing
- Click through all three sign-up flows, including Back/Continue and validation, at phone and desktop sizes.
- Test sign-in redirects, password reset and protected pages.
- Signed-in testing here is limited because the app uses your own external backend. Final sign-in checks will need you to sign in on the preview.

## Not changing
- No database changes are planned. Existing users, passwords, IDs, roles and sessions stay as they are. The same server functions and sign-up details are used (`portal_type`, `entity_application_name`, and so on), so the existing new-user setup keeps working.

## Technical details
- New files: `src/components/auth/{AuthLanding,AccountTypePicker,SignUpWizard,WizardProgress,steps/*}.tsx`, plus `src/lib/roleRedirect.ts`, which works out the role from `user_roles` and `profiles.status` after `getUser()`.
- The current `StudentTab`/`CorporateTab` logic (mask RPC, `profile_id_taken`, domain check, `signUp` metadata) moves into the wizard's submit step unchanged. `PortalTabs` is retired.
- Colour and effect settings live in `index.css` and `tailwind.config.ts`; shadcn variants get updated. Search for `backdrop-blur`, `bg-gradient`, `glass` and `shadow-glow` and replace them with the new settings.
- The wizard stays on one page, with no page loads between steps.

-- =====================================================================
-- ROLES, TEAM INVITES & OWNERSHIP — schema (Part 1)
-- Spec: mijedu-roles-teams-implementation-spec.md §3
-- 2026-08-08
--
-- Adaptations vs spec (verified against live DB):
--   * profiles.id is NOT the auth user id — profiles.user_id is. All new
--     user-referencing FKs point at auth.users(id), matching user_roles.
--   * user_roles has a legacy `tribe` (name) column but no tribe_id — we
--     add tribe_id here and backfill it from the name.
--   * No `pages` table existed — created here for the media_house "Page"
--     entity (entity_type 'page' target).
--   * RLS on user_roles INSERT/DELETE is REPLACED in the functions
--     migration (policies OR together; separate guardrail policies would
--     weaken, not strengthen, so the guards are folded into one policy).
-- =====================================================================

-- 3.1 media_house role (same tier as vip_brand — entity ownership marker)
DO $$ BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'media_house';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3.2 Entity application fields (pending Brand/Media applicants)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS entity_application text
    CHECK (entity_application IN ('brand_pending','media_pending')) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS entity_application_name text DEFAULT NULL;

-- 3.3 Platform ownership (exactly one owner ever)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_platform_owner boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS one_platform_owner_idx
  ON public.profiles (is_platform_owner) WHERE is_platform_owner = true;

-- One-time backfill of the existing hardcoded super_admin
UPDATE public.profiles SET is_platform_owner = true
  WHERE user_id = '2a38112a-2371-4eea-b8f6-73adee211d94'
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE is_platform_owner = true);

-- 3.4 Tribe ownership
ALTER TABLE public.tribes
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- user_roles: add tribe_id (legacy model tracked tribe by name in `tribe`)
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS tribe_id uuid REFERENCES public.tribes(id) ON DELETE SET NULL;

-- Backfill user_roles.tribe_id from the legacy tribe name column
UPDATE public.user_roles ur
SET tribe_id = t.id
FROM public.tribes t
WHERE ur.tribe_id IS NULL AND ur.tribe = t.name;

-- One-time backfill: earliest tribe_admin per tribe becomes owner
UPDATE public.tribes t
SET owner_id = (
  SELECT ur.user_id FROM public.user_roles ur
  WHERE ur.role = 'tribe_admin' AND ur.tribe_id = t.id
  ORDER BY ur.created_at ASC LIMIT 1
)
WHERE t.owner_id IS NULL;

-- 3.5 Shared enums for invites/teams
DO $$ BEGIN
  CREATE TYPE public.entity_type AS ENUM ('brand', 'page', 'tribe');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.team_role AS ENUM ('owner', 'admin', 'editor', 'viewer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3.6 entity_invites (shared by brand, page, and tribe referrals)
CREATE TABLE IF NOT EXISTS public.entity_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type public.entity_type NOT NULL,
  entity_id uuid NOT NULL,
  email text NOT NULL,
  team_role public.team_role NOT NULL DEFAULT 'editor',
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','expired','revoked')),
  token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE INDEX IF NOT EXISTS entity_invites_token_idx ON public.entity_invites(token);
CREATE INDEX IF NOT EXISTS entity_invites_email_idx ON public.entity_invites(email);
CREATE INDEX IF NOT EXISTS entity_invites_entity_idx ON public.entity_invites(entity_type, entity_id);

-- 3.7 entity_members (brand/page team membership only — tribes keep user_roles)
CREATE TABLE IF NOT EXISTS public.entity_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type public.entity_type NOT NULL CHECK (entity_type IN ('brand','page')),
  entity_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team_role public.team_role NOT NULL,
  invited_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id, user_id)
);

CREATE INDEX IF NOT EXISTS entity_members_entity_idx ON public.entity_members(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS entity_members_user_idx ON public.entity_members(user_id);

-- Page entity (media_house owners). Brand-like storefront for media hubs.
CREATE TABLE IF NOT EXISTS public.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  description text,
  logo_url text,
  is_active boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.8 RLS enablement + guardrails
ALTER TABLE public.entity_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entity_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

-- Profiles: the three new columns are NOT client-updatable (self-promotion
-- to platform owner, or self-editing/clearing an application, would be
-- privilege escalation). Only SECURITY DEFINER functions (promote_entity_application)
-- and the signup trigger may write them.
REVOKE UPDATE (is_platform_owner, entity_application, entity_application_name)
  ON public.profiles FROM authenticated;

-- Profiles SELECT is column-restricted; expose the new non-sensitive columns
-- so the executive console (pending queue) and the applicant's own pending
-- screen can read them.
DO $$
DECLARE col text;
BEGIN
  FOREACH col IN ARRAY ARRAY['is_platform_owner', 'entity_application', 'entity_application_name'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = col) THEN
      EXECUTE format('GRANT SELECT (%I) ON public.profiles TO authenticated', col);
    END IF;
  END LOOP;
END $$;

-- Pages RLS
CREATE POLICY pages_select ON public.pages
  FOR SELECT TO authenticated USING (true);
CREATE POLICY pages_insert ON public.pages
  FOR INSERT TO authenticated WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY pages_update ON public.pages
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin(auth.uid()));
CREATE POLICY pages_delete ON public.pages
  FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));

-- NOTE: entity_members / entity_invites RLS policies live in the functions
-- migration (20260808110200_roles_teams_functions.sql) because they call the
-- RLS helper functions created there (Postgres requires the function to exist
-- when the policy is created).
--
-- entity_members INSERT has NO policy — rows are only created through the
-- SECURITY DEFINER accept_entity_invite(). entity_invites DELETE is managed
-- via UPDATE status='revoked'; no direct row deletion policy.

NOTIFY pgrst, 'reload schema';

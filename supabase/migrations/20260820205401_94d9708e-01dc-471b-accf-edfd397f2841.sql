
ALTER TABLE public.tribes
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS contacts jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS is_announcement boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_reel boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.enforce_pin_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count int;
BEGIN
  IF NEW.is_pinned IS TRUE AND (TG_OP = 'INSERT' OR OLD.is_pinned IS DISTINCT FROM true) THEN
    SELECT count(*) INTO _count
      FROM public.posts p
      WHERE p.is_pinned = true
        AND p.id <> NEW.id
        AND (
          (NEW.tribe_id IS NOT NULL AND p.tribe_id = NEW.tribe_id)
          OR (NEW.tribe_id IS NULL AND NEW.target_tribe IS NOT NULL AND p.target_tribe = NEW.target_tribe)
        );
    IF _count >= 3 THEN
      RAISE EXCEPTION 'A tribe can have at most 3 pinned posts';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pin_cap ON public.posts;
CREATE TRIGGER trg_enforce_pin_cap
  BEFORE INSERT OR UPDATE OF is_pinned ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pin_cap();

CREATE TABLE IF NOT EXISTS public.verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL CHECK (subject_type IN ('student','brand','tribe')),
  subject_id uuid NOT NULL,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid REFERENCES auth.users(id),
  review_reason text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.verification_requests TO authenticated;
GRANT ALL ON public.verification_requests TO service_role;

ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own verification requests" ON public.verification_requests;
CREATE POLICY "own verification requests"
  ON public.verification_requests FOR SELECT TO authenticated
  USING (requested_by = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "create own verification request" ON public.verification_requests;
CREATE POLICY "create own verification request"
  ON public.verification_requests FOR INSERT TO authenticated
  WITH CHECK (requested_by = auth.uid());

DROP POLICY IF EXISTS "admins review verification requests" ON public.verification_requests;
CREATE POLICY "admins review verification requests"
  ON public.verification_requests FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_verification_requests_status
  ON public.verification_requests (status, created_at DESC);

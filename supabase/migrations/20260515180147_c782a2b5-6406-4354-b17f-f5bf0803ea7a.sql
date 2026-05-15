
-- Verification + capacity columns
ALTER TABLE public.tribes ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.tribes ADD COLUMN IF NOT EXISTS member_limit INTEGER;

ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS member_limit INTEGER;

ALTER TABLE public.library_courses ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.library_courses ADD COLUMN IF NOT EXISTS member_limit INTEGER;

-- Hub members table for library_courses capacity tracking
CREATE TABLE IF NOT EXISTS public.hub_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  hub_id UUID NOT NULL REFERENCES public.library_courses(id) ON DELETE CASCADE,
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, hub_id)
);

ALTER TABLE public.hub_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "hub_members_select" ON public.hub_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE POLICY "hub_members_insert" ON public.hub_members
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "hub_members_delete" ON public.hub_members
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- Hub population limit trigger
CREATE OR REPLACE FUNCTION public.check_hub_population_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_count INT;
  allowed_limit INT;
BEGIN
  SELECT member_limit INTO allowed_limit FROM public.library_courses WHERE id = NEW.hub_id;
  IF allowed_limit IS NOT NULL THEN
    SELECT COUNT(*) INTO current_count FROM public.hub_members WHERE hub_id = NEW.hub_id;
    IF current_count >= allowed_limit THEN
      RAISE EXCEPTION 'This Hub has reached its maximum capacity limit.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_hub_limit ON public.hub_members;
CREATE TRIGGER enforce_hub_limit
  BEFORE INSERT ON public.hub_members
  FOR EACH ROW EXECUTE FUNCTION public.check_hub_population_limit();

-- Tribe population limit trigger (on profiles.tribe_id changes)
CREATE OR REPLACE FUNCTION public.check_tribe_population_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_count INT;
  allowed_limit INT;
BEGIN
  IF NEW.tribe_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.tribe_id IS NOT DISTINCT FROM OLD.tribe_id THEN
    RETURN NEW;
  END IF;
  SELECT member_limit INTO allowed_limit FROM public.tribes WHERE id = NEW.tribe_id;
  IF allowed_limit IS NOT NULL THEN
    SELECT COUNT(*) INTO current_count FROM public.profiles WHERE tribe_id = NEW.tribe_id;
    IF current_count >= allowed_limit THEN
      RAISE EXCEPTION 'This Tribe has reached its maximum capacity limit.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_tribe_limit ON public.profiles;
CREATE TRIGGER enforce_tribe_limit
  BEFORE INSERT OR UPDATE OF tribe_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.check_tribe_population_limit();

-- Restore SELECT grants on live-only profiles columns (Lovable drift).
--
-- The live `profiles` table has columns that do not exist in the migration
-- files (`status`, `queue_position`, `terms_accepted_at`, plus sensitive
-- ones deliberately NOT granted: `verification_code`, `student_id_url`,
-- `student_id_number`, `student_id_card_url`, `push_token`).
--
-- Migration 20260731200000 narrowed grants to a fixed column list, and
-- PostgREST silently omits un-granted columns from select('*'). That broke
-- client reads of the live-only columns (TermsModal blocking modal,
-- QueueDashboard). This restores SELECT on the non-sensitive ones.
--
-- Guarded so it also applies cleanly on a fresh clone whose schema matches
-- the migration files (columns absent -> skipped).

DO $$
DECLARE col text;
BEGIN
  FOREACH col IN ARRAY ARRAY['status', 'queue_position', 'terms_accepted_at'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = col) THEN
      EXECUTE format('GRANT SELECT (%I) ON public.profiles TO authenticated', col);
    END IF;
  END LOOP;
END $$;

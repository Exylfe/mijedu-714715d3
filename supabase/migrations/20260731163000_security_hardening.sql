-- ============================================================
-- SECURITY HARDENING (Phase 0/1)
-- 2026-07-31
--
-- 1. Enables RLS on all core tables. The policies for these tables
--    were created in earlier migrations, but `ENABLE ROW LEVEL
--    SECURITY` was never issued for them, so the policies were inert
--    and table access fell back to raw role grants.
-- 2. Closes over-permissive policies (product_categories, error_logs).
-- 3. Hardens match_library_chunks: revokes PUBLIC execute and requires
--    an authenticated caller (previously callable by anon, dumping any
--    course's document chunks).
-- 4. Scopes storage uploads/reads to the caller's own folder.
-- ============================================================

-- 1. RLS ON ALL CORE TABLES (idempotent; no-op where already enabled)
ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reactions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_views        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reports      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entity_follows    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_views     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_clicks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banner_views      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tribes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promoted_posts    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_shops     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_action_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.points_history    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_documents  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories        ENABLE ROW LEVEL SECURITY;

-- 2a. product_categories: INSERT/DELETE were `WITH CHECK (true)` / `USING (true)`
DROP POLICY IF EXISTS product_categories_insert ON public.product_categories;
DROP POLICY IF EXISTS product_categories_delete ON public.product_categories;
CREATE POLICY product_categories_insert ON public.product_categories
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY product_categories_delete ON public.product_categories
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- 2b. error_logs: bind INSERT to the caller (or null for unauthenticated
-- errors); prevents forging error entries as another user.
DROP POLICY IF EXISTS "Anyone authenticated can insert errors" ON public.error_logs;
CREATE POLICY "Anyone authenticated can insert errors"
  ON public.error_logs FOR INSERT TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- 3. match_library_chunks: authenticated-only, revoke PUBLIC/anon execute
REVOKE EXECUTE ON FUNCTION public.match_library_chunks(uuid, extensions.vector, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.match_library_chunks(uuid, extensions.vector, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.match_library_chunks(uuid, extensions.vector, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.match_library_chunks(
  p_course_id uuid,
  p_query_embedding extensions.vector(768),
  p_match_count integer DEFAULT 6
)
RETURNS TABLE (id uuid, document_id uuid, content text, similarity float)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'permission denied';
  END IF;
  RETURN QUERY
    SELECT c.id, c.document_id, c.content,
      1 - (c.embedding <=> p_query_embedding) AS similarity
    FROM public.library_chunks c
    WHERE c.course_id = p_course_id AND c.embedding IS NOT NULL
    ORDER BY c.embedding <=> p_query_embedding
    LIMIT p_match_count;
END;
$$;

-- 4a. post-media: uploads must live under the caller's own folder
-- (all client upload paths are `<user_id>/<category>/...`)
DROP POLICY IF EXISTS "Auth upload post-media" ON storage.objects;
CREATE POLICY "Auth upload post-media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'post-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4b. course-documents: uploads live under `library/<course_id>/<user_id>/...`
DROP POLICY IF EXISTS "Auth upload course-documents" ON storage.objects;
CREATE POLICY "Auth upload course-documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'course-documents'
    AND (storage.foldername(name))[3] = auth.uid()::text
  );

-- 4c. course-documents read: the previous policy matched on
-- `foldername(name)[1] = auth.uid()`, which never matches the real
-- `library/<course_id>/<user_id>/...` layout (uploaders could not read
-- their own documents). Fix to the actual path position.
DROP POLICY IF EXISTS "Auth read course-documents" ON storage.objects;
CREATE POLICY "Auth read course-documents" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'course-documents'
    AND ((storage.foldername(name))[3] = auth.uid()::text OR public.is_admin(auth.uid()))
  );

-- 5. Tribe leaderboard: aggregate server-side. The client previously
-- pulled every verified profile (`select('tribe, points')` — O(N) rows
-- per mount) and grouped in JS. This RPC returns the top tribes only.
-- Sums are cast to double precision so PostgREST serializes them as
-- JSON numbers (the UI calls `total_points.toFixed(1)`).
CREATE OR REPLACE FUNCTION public.get_tribe_leaderboard(p_limit integer DEFAULT 10)
RETURNS TABLE (tribe text, total_points double precision, member_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'permission denied';
  END IF;
  RETURN QUERY
    SELECT p.tribe,
           SUM(p.points)::double precision AS total_points,
           COUNT(*)::bigint AS member_count
    FROM public.profiles p
    WHERE p.is_verified = true AND p.tribe IS NOT NULL
    GROUP BY p.tribe
    ORDER BY total_points DESC
    LIMIT p_limit;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_tribe_leaderboard(integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_tribe_leaderboard(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_tribe_leaderboard(integer) TO authenticated;

-- ============================================================
-- 6. AI usage rate limiting (server-side enforcement)
-- ============================================================
-- The client-side AI caps (3 queries/session, `useAIChat.ts`) are
-- bypassable by calling the edge function directly. This table backs
-- a per-user rate limiter: rows are keyed by (user_id, scope) where
-- scope is 'min' (rolling per-minute window) or 'session:<id>'
-- (rolling 24h window tied to a client-generated chat session id).
-- Stale rows (idle > 24h) are purged on every tick.
CREATE TABLE IF NOT EXISTS public.ai_usage (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scope text NOT NULL,
  count integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scope)
);

CREATE INDEX IF NOT EXISTS ai_usage_window_start_idx
  ON public.ai_usage (window_start);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

-- No direct access: the table is only reachable through the
-- SECURITY DEFINER function below (auth.uid()-checked).
REVOKE ALL ON TABLE public.ai_usage FROM anon;
REVOKE ALL ON TABLE public.ai_usage FROM authenticated;

-- Atomically rotates the window and increments the counter, then
-- reports whether the caller is still within `p_limit`. Returns
-- allowed=false (and the current count) once the limit is exceeded.
CREATE OR REPLACE FUNCTION public.ai_usage_tick(p_scope text, p_limit integer, p_window_seconds integer)
RETURNS TABLE (allowed boolean, current_count integer)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'permission denied';
  END IF;

  -- Bound table growth: drop rows that have been idle > 24h.
  DELETE FROM public.ai_usage
  WHERE window_start < now() - interval '24 hours';

  INSERT INTO public.ai_usage AS u (user_id, scope, count, window_start)
  VALUES (v_uid, p_scope, 1, now())
  ON CONFLICT (user_id, scope) DO UPDATE
    SET count = CASE
          WHEN u.window_start < now() - make_interval(secs => p_window_seconds) THEN 1
          ELSE u.count + 1
        END,
        window_start = CASE
          WHEN u.window_start < now() - make_interval(secs => p_window_seconds) THEN now()
          ELSE u.window_start
        END
  RETURNING u.count INTO v_count;

  RETURN QUERY SELECT (v_count <= p_limit) AS allowed, v_count AS current_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ai_usage_tick(text, integer, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ai_usage_tick(text, integer, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.ai_usage_tick(text, integer, integer) TO authenticated;

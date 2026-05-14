-- Per-user saved library courses ("My Projects" in the AI Assistant)
CREATE TABLE IF NOT EXISTS public.user_library_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.library_courses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);

ALTER TABLE public.user_library_courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_library_courses_select"
  ON public.user_library_courses FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "user_library_courses_insert"
  ON public.user_library_courses FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_library_courses_delete"
  ON public.user_library_courses FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_user_library_courses_user ON public.user_library_courses(user_id);
CREATE INDEX IF NOT EXISTS idx_library_courses_code_lower ON public.library_courses(lower(course_code));
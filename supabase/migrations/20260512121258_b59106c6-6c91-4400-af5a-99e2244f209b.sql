
CREATE EXTENSION IF NOT EXISTS vector;

DROP TABLE IF EXISTS public.academic_legacy_docs CASCADE;
DROP TABLE IF EXISTS public.library_courses CASCADE;

CREATE TABLE public.library_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tribe text NOT NULL,
  program text NOT NULL,
  year integer NOT NULL,
  semester integer NOT NULL,
  course_name text NOT NULL,
  academic_brain_summary text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tribe, program, year, semester, course_name)
);
ALTER TABLE public.library_courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_courses_select ON public.library_courses FOR SELECT TO authenticated USING (true);
CREATE POLICY library_courses_insert ON public.library_courses FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY library_courses_update ON public.library_courses FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY library_courses_delete ON public.library_courses FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.library_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.library_courses(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL,
  file_url text NOT NULL,
  file_hash text NOT NULL,
  title text NOT NULL,
  summary text,
  token_count integer DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, file_hash)
);
CREATE INDEX idx_library_documents_course ON public.library_documents(course_id);
ALTER TABLE public.library_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_documents_select ON public.library_documents FOR SELECT TO authenticated USING (true);
CREATE POLICY library_documents_insert ON public.library_documents FOR INSERT TO authenticated WITH CHECK (uploaded_by = auth.uid());
CREATE POLICY library_documents_update ON public.library_documents FOR UPDATE TO authenticated USING (uploaded_by = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY library_documents_delete ON public.library_documents FOR DELETE TO authenticated USING (uploaded_by = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE public.library_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.library_documents(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.library_courses(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  embedding extensions.vector(768),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_library_chunks_course ON public.library_chunks(course_id);
CREATE INDEX idx_library_chunks_document ON public.library_chunks(document_id);
CREATE INDEX idx_library_chunks_embedding ON public.library_chunks USING ivfflat (embedding extensions.vector_cosine_ops) WITH (lists = 100);
ALTER TABLE public.library_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_chunks_select ON public.library_chunks FOR SELECT TO authenticated USING (true);
CREATE POLICY library_chunks_insert ON public.library_chunks FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY library_chunks_delete ON public.library_chunks FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.library_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.library_courses(id) ON DELETE CASCADE,
  title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.library_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_chats_select ON public.library_chats FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY library_chats_insert ON public.library_chats FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY library_chats_update ON public.library_chats FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY library_chats_delete ON public.library_chats FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.library_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.library_chats(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  citations jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.library_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_messages_select ON public.library_messages FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY library_messages_insert ON public.library_messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.match_library_chunks(
  p_course_id uuid,
  p_query_embedding extensions.vector(768),
  p_match_count integer DEFAULT 6
)
RETURNS TABLE (id uuid, document_id uuid, content text, similarity float)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT c.id, c.document_id, c.content,
    1 - (c.embedding <=> p_query_embedding) AS similarity
  FROM public.library_chunks c
  WHERE c.course_id = p_course_id AND c.embedding IS NOT NULL
  ORDER BY c.embedding <=> p_query_embedding
  LIMIT p_match_count;
$$;

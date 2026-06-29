
-- Chat type enums
DO $$ BEGIN
  CREATE TYPE public.chat_type AS ENUM ('general','librarian');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.chat_sender AS ENUM ('user','ai');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- chats
CREATE TABLE IF NOT EXISTS public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.chat_type NOT NULL,
  course_id uuid REFERENCES public.library_courses(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chats TO authenticated;
GRANT ALL ON public.chats TO service_role;

ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own chats" ON public.chats
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS chats_user_type_updated_idx
  ON public.chats(user_id, type, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS chats_user_course_unique
  ON public.chats(user_id, course_id) WHERE type = 'librarian';

-- chat_messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender public.chat_sender NOT NULL,
  content text NOT NULL,
  attached_file_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users access messages of own chats" ON public.chat_messages
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.chats c WHERE c.id = chat_messages.chat_id AND c.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.chats c WHERE c.id = chat_messages.chat_id AND c.user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS chat_messages_chat_idx
  ON public.chat_messages(chat_id, created_at);

-- updated_at trigger for chats
CREATE OR REPLACE FUNCTION public.touch_chats_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS trg_touch_chats ON public.chats;
CREATE TRIGGER trg_touch_chats BEFORE UPDATE ON public.chats
  FOR EACH ROW EXECUTE FUNCTION public.touch_chats_updated_at();

-- Admin-only student ID lookup
CREATE OR REPLACE FUNCTION public.admin_get_student_id(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller uuid := auth.uid();
  _sid text;
BEGIN
  IF _caller IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF NOT public.is_admin(_caller) THEN RAISE EXCEPTION 'permission denied'; END IF;
  -- Tribe admins limited to their own tribe; super admins see all.
  IF public.is_super_admin(_caller) THEN
    SELECT student_id_number INTO _sid FROM public.profiles WHERE user_id = _user_id;
  ELSE
    SELECT p.student_id_number INTO _sid
      FROM public.profiles p
      JOIN public.profiles a ON a.user_id = _caller
      WHERE p.user_id = _user_id AND p.tribe_id = a.tribe_id;
  END IF;
  RETURN _sid;
END $$;

GRANT EXECUTE ON FUNCTION public.admin_get_student_id(uuid) TO authenticated;

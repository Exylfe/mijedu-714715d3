-- 1. Extend support_threads
ALTER TABLE public.support_threads
  ADD COLUMN IF NOT EXISTS admin_id uuid,
  ADD COLUMN IF NOT EXISTS unread_for_user boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unread_for_admin boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_support_threads_admin ON public.support_threads(admin_id);
CREATE INDEX IF NOT EXISTS idx_support_threads_user_admin ON public.support_threads(user_id, admin_id);

-- 2. Extend support_messages with attachments
ALTER TABLE public.support_messages
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 3. Update trigger function to handle unread flags + notifications
CREATE OR REPLACE FUNCTION public.bump_support_thread_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _thread RECORD;
  _recipient uuid;
BEGIN
  SELECT * INTO _thread FROM public.support_threads WHERE id = NEW.thread_id;

  IF NEW.sender_role = 'admin' THEN
    UPDATE public.support_threads
      SET last_message_at = now(),
          unread_for_user = true,
          unread_for_admin = false
      WHERE id = NEW.thread_id;
    _recipient := _thread.user_id;
  ELSE
    UPDATE public.support_threads
      SET last_message_at = now(),
          unread_for_admin = true,
          unread_for_user = false
      WHERE id = NEW.thread_id;
    _recipient := _thread.admin_id; -- may be null for general threads
  END IF;

  -- Notify the recipient (user or specific admin)
  IF _recipient IS NOT NULL AND _recipient <> NEW.sender_id THEN
    INSERT INTO public.notifications (user_id, actor_id, type, entity_type, entity_id, message)
    VALUES (
      _recipient,
      NEW.sender_id,
      'support_message',
      'support_thread',
      NEW.thread_id::text,
      LEFT(NEW.content, 140)
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Storage bucket for attachments (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('support-attachments', 'support-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- 5. Storage RLS policies: thread-scoped path = <thread_id>/<filename>
DROP POLICY IF EXISTS "support_attachments_select" ON storage.objects;
CREATE POLICY "support_attachments_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'support-attachments'
  AND (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.support_threads t
      WHERE t.id::text = (storage.foldername(name))[1]
        AND t.user_id = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "support_attachments_insert" ON storage.objects;
CREATE POLICY "support_attachments_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'support-attachments'
  AND (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.support_threads t
      WHERE t.id::text = (storage.foldername(name))[1]
        AND t.user_id = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "support_attachments_delete" ON storage.objects;
CREATE POLICY "support_attachments_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'support-attachments'
  AND (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.support_threads t
      WHERE t.id::text = (storage.foldername(name))[1]
        AND t.user_id = auth.uid()
    )
  )
);
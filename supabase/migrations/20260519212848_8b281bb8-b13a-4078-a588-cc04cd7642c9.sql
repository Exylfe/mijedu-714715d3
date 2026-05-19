-- 1. Brands: required email domain
ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS required_email_domain text;

-- 2. Tribes: entity_type for portal filtering
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='tribes' AND column_name='entity_type'
  ) THEN
    ALTER TABLE public.tribes ADD COLUMN entity_type text NOT NULL DEFAULT 'college';
    ALTER TABLE public.tribes ADD CONSTRAINT tribes_entity_type_check
      CHECK (entity_type IN ('college','brand','media_hub'));
  END IF;
END$$;

-- 3. Support messages: direct receiver routing
ALTER TABLE public.support_messages
  ADD COLUMN IF NOT EXISTS receiver_id uuid;

CREATE INDEX IF NOT EXISTS support_messages_thread_created_idx
  ON public.support_messages (thread_id, created_at DESC);

CREATE INDEX IF NOT EXISTS support_messages_receiver_idx
  ON public.support_messages (receiver_id);

-- Tighten RLS for direct messaging
DROP POLICY IF EXISTS support_messages_select ON public.support_messages;
DROP POLICY IF EXISTS support_messages_insert ON public.support_messages;
DROP POLICY IF EXISTS support_messages_update ON public.support_messages;

CREATE POLICY support_messages_select ON public.support_messages
  FOR SELECT TO authenticated
  USING (
    sender_id = auth.uid()
    OR receiver_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.support_threads t
      WHERE t.id = support_messages.thread_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY support_messages_insert ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.is_admin(auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.support_threads t
        WHERE t.id = support_messages.thread_id AND t.user_id = auth.uid()
      )
    )
  );

CREATE POLICY support_messages_update ON public.support_messages
  FOR UPDATE TO authenticated
  USING (
    sender_id = auth.uid()
    OR receiver_id = auth.uid()
    OR public.is_admin(auth.uid())
  );
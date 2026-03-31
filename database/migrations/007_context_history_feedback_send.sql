-- Persist intake context snapshots and explicit feedback publishing.

CREATE TABLE IF NOT EXISTS public.response_set_context_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_set_id UUID NOT NULL REFERENCES public.response_sets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_plan_text TEXT,
  business_plan_file_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_response_set_context_history_rs
  ON public.response_set_context_history(response_set_id, created_at DESC);

ALTER TABLE public.response_set_context_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own response_set_context_history" ON public.response_set_context_history
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own response_set_context_history" ON public.response_set_context_history
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can read all response_set_context_history" ON public.response_set_context_history
  FOR SELECT TO authenticated
  USING (public.is_admin());

ALTER TABLE public.user_checklist_tasks
  ADD COLUMN IF NOT EXISTS admin_feedback_sent_at TIMESTAMPTZ;

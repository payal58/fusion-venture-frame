-- Add notes + allow users to update context history entries.

ALTER TABLE public.response_set_context_history
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.response_set_context_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update own response_set_context_history" ON public.response_set_context_history;
CREATE POLICY "Users can update own response_set_context_history"
  ON public.response_set_context_history
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


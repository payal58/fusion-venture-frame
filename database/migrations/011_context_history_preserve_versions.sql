-- Keep snapshot rows when a response set is deleted; allow null response_set_id for archived versions.

ALTER TABLE public.response_set_context_history
  DROP CONSTRAINT IF EXISTS response_set_context_history_response_set_id_fkey;

ALTER TABLE public.response_set_context_history
  ALTER COLUMN response_set_id DROP NOT NULL;

ALTER TABLE public.response_set_context_history
  ADD CONSTRAINT response_set_context_history_response_set_id_fkey
  FOREIGN KEY (response_set_id) REFERENCES public.response_sets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_response_set_context_history_user_created
  ON public.response_set_context_history(user_id, created_at DESC);

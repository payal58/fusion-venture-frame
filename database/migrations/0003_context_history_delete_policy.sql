-- Allow founders to delete their own notebook snapshots.
-- Apply in Supabase SQL editor (staging + prod).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public'
      AND tablename='response_set_context_history'
      AND policyname='Users can delete own response_set_context_history'
  ) THEN
    CREATE POLICY "Users can delete own response_set_context_history"
      ON public.response_set_context_history
      FOR DELETE
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;


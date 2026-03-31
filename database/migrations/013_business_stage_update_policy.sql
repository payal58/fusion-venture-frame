-- Allow founders to update their own business_stage rows.
-- Needed because upsert() can execute UPDATE on conflict and we also update inferred_industry/stage_rationale.

ALTER TABLE public.business_stage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update own business_stage" ON public.business_stage;
CREATE POLICY "Users can update own business_stage"
  ON public.business_stage
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


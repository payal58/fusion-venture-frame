-- Store past AI feedback + canvas snapshot for founder review
ALTER TABLE public.business_model_canvases
  ADD COLUMN IF NOT EXISTS feedback_snapshots JSONB NOT NULL DEFAULT '[]'::jsonb;

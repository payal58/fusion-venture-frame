-- One Business Model Canvas per founder; blocks hold 9 BMC sections as JSON strings.

CREATE TABLE IF NOT EXISTS public.business_model_canvases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocks JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_feedback TEXT,
  ai_feedback_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_model_canvases_user ON public.business_model_canvases(user_id);

ALTER TABLE public.business_model_canvases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own business_model_canvas"
  ON public.business_model_canvases
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can read all business_model_canvas"
  ON public.business_model_canvases
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

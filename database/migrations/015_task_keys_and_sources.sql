-- Add stable AI keys + source response set linkage for de-duplication across retakes.

ALTER TABLE public.user_checklist_tasks
  ADD COLUMN IF NOT EXISTS ai_key TEXT,
  ADD COLUMN IF NOT EXISTS source_response_set_id UUID REFERENCES public.response_sets(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_user_checklist_tasks_user_ai_key
  ON public.user_checklist_tasks(user_id, ai_key)
  WHERE ai_key IS NOT NULL;

ALTER TABLE public.user_roadmap_tasks
  ADD COLUMN IF NOT EXISTS ai_key TEXT,
  ADD COLUMN IF NOT EXISTS source_response_set_id UUID REFERENCES public.response_sets(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_user_roadmap_tasks_user_ai_key
  ON public.user_roadmap_tasks(user_id, ai_key)
  WHERE ai_key IS NOT NULL;


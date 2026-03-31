-- Allow AI-generated checklist/roadmap items without relying on global templates.

ALTER TABLE public.user_checklist_tasks
  ALTER COLUMN template_id DROP NOT NULL;

ALTER TABLE public.user_checklist_tasks
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS order_index INT NOT NULL DEFAULT 0;

ALTER TABLE public.user_roadmap_tasks
  ALTER COLUMN template_id DROP NOT NULL;

ALTER TABLE public.user_roadmap_tasks
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS timeframe TEXT,
  ADD COLUMN IF NOT EXISTS order_index INT NOT NULL DEFAULT 0;

-- Soft consistency: either template_id is present OR title is present.
ALTER TABLE public.user_checklist_tasks
  ADD CONSTRAINT user_checklist_tasks_template_or_title
  CHECK (template_id IS NOT NULL OR (title IS NOT NULL AND length(trim(title)) > 0));

ALTER TABLE public.user_roadmap_tasks
  ADD CONSTRAINT user_roadmap_tasks_template_or_title
  CHECK (template_id IS NOT NULL OR (title IS NOT NULL AND length(trim(title)) > 0));


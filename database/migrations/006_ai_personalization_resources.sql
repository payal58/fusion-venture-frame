-- AI personalization + resource categorization support

ALTER TABLE public.business_stage
  ADD COLUMN IF NOT EXISTS inferred_industry TEXT,
  ADD COLUMN IF NOT EXISTS stage_rationale TEXT;

ALTER TABLE public.user_roadmap_tasks
  ADD COLUMN IF NOT EXISTS subtasks JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS industries TEXT[] NOT NULL DEFAULT '{}'::text[];

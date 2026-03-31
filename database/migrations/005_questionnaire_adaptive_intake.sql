-- Adaptive questionnaire support: business-plan context + AI follow-up questions/answers.

ALTER TABLE public.response_sets
  ADD COLUMN IF NOT EXISTS business_plan_text TEXT,
  ADD COLUMN IF NOT EXISTS business_plan_file_name TEXT,
  ADD COLUMN IF NOT EXISTS business_plan_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS ai_followup_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_followup_answers JSONB NOT NULL DEFAULT '{}'::jsonb;

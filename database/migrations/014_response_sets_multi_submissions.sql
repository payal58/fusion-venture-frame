-- Allow multiple submissions per user/questionnaire, while keeping exactly one draft.

ALTER TABLE public.response_sets
  DROP CONSTRAINT IF EXISTS response_sets_user_id_questionnaire_id_key;

-- Enforce a single active draft per user per questionnaire.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_response_sets_user_questionnaire_draft
  ON public.response_sets(user_id, questionnaire_id)
  WHERE status = 'draft';


-- Minimal async job table for AI-heavy work.
-- Apply in Supabase SQL editor (staging + prod).

-- Supabase/Postgres does not support `CREATE TYPE IF NOT EXISTS`, so guard it manually.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'ai_job_status'
  ) THEN
    CREATE TYPE public.ai_job_status AS ENUM ('queued', 'running', 'succeeded', 'failed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ai_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL,
  status public.ai_job_status NOT NULL DEFAULT 'queued',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_user_created ON public.ai_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status_created ON public.ai_jobs(status, created_at ASC);

ALTER TABLE public.ai_jobs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_jobs' AND policyname='Users can read own ai_jobs'
  ) THEN
    CREATE POLICY "Users can read own ai_jobs" ON public.ai_jobs
      FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_jobs' AND policyname='Users can insert own ai_jobs'
  ) THEN
    CREATE POLICY "Users can insert own ai_jobs" ON public.ai_jobs
      FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Claim queued jobs atomically. Intended for server-side runner using service role,
-- but still safe under RLS because service role bypasses RLS.
CREATE OR REPLACE FUNCTION public.claim_ai_jobs(p_max INT DEFAULT 5)
RETURNS SETOF public.ai_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH picked AS (
    SELECT id
    FROM public.ai_jobs
    WHERE status = 'queued'
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT p_max
  )
  UPDATE public.ai_jobs j
    SET status = 'running',
        started_at = NOW(),
        updated_at = NOW()
  FROM picked
  WHERE j.id = picked.id
  RETURNING j.*;
$$;

REVOKE ALL ON FUNCTION public.claim_ai_jobs(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_ai_jobs(INT) TO authenticated;


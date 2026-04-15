-- Durable AI rate limiting (per-user, per-route) using Postgres.
-- Apply in Supabase SQL editor (staging + prod), then set AI_RATE_LIMIT_MODE=pg.

CREATE TABLE IF NOT EXISTS public.ai_rate_limits (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  route_key TEXT NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL,
  count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, route_key)
);

ALTER TABLE public.ai_rate_limits ENABLE ROW LEVEL SECURITY;

-- Only allow the user to see/update their own limiter row (server uses user token).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_rate_limits' AND policyname='Users can read own ai_rate_limits'
  ) THEN
    CREATE POLICY "Users can read own ai_rate_limits" ON public.ai_rate_limits
      FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_rate_limits' AND policyname='Users can upsert own ai_rate_limits'
  ) THEN
    CREATE POLICY "Users can upsert own ai_rate_limits" ON public.ai_rate_limits
      FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = user_id);

    CREATE POLICY "Users can update own ai_rate_limits" ON public.ai_rate_limits
      FOR UPDATE TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Atomic rate-limit check + increment.
-- Returns whether the caller is allowed, and retryAfterSec when blocked.
CREATE OR REPLACE FUNCTION public.check_ai_rate_limit(
  p_route_key TEXT,
  p_max_requests INT,
  p_window_ms INT DEFAULT 600000
)
RETURNS TABLE (
  ok BOOLEAN,
  retry_after_sec INT,
  count INT,
  window_started_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_now TIMESTAMPTZ := NOW();
  v_win INTERVAL := make_interval(secs => GREATEST(1, p_window_ms)::numeric / 1000);
  v_row public.ai_rate_limits%ROWTYPE;
  v_should_reset BOOLEAN := false;
  v_new_count INT := 0;
  v_retry INT := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN QUERY SELECT false, 60, 0, v_now;
    RETURN;
  END IF;

  SELECT * INTO v_row
  FROM public.ai_rate_limits
  WHERE user_id = v_user_id AND route_key = p_route_key
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.ai_rate_limits (user_id, route_key, window_started_at, count, updated_at)
    VALUES (v_user_id, p_route_key, v_now, 1, v_now);
    RETURN QUERY SELECT true, 0, 1, v_now;
    RETURN;
  END IF;

  v_should_reset := (v_now >= (v_row.window_started_at + v_win));
  IF v_should_reset THEN
    v_new_count := 1;
    UPDATE public.ai_rate_limits
      SET window_started_at = v_now,
          count = v_new_count,
          updated_at = v_now
      WHERE user_id = v_user_id AND route_key = p_route_key;
    RETURN QUERY SELECT true, 0, v_new_count, v_now;
    RETURN;
  END IF;

  IF v_row.count >= p_max_requests THEN
    v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_row.window_started_at + v_win) - v_now)))::int);
    RETURN QUERY SELECT false, v_retry, v_row.count, v_row.window_started_at;
    RETURN;
  END IF;

  v_new_count := v_row.count + 1;
  UPDATE public.ai_rate_limits
    SET count = v_new_count,
        updated_at = v_now
    WHERE user_id = v_user_id AND route_key = p_route_key;

  RETURN QUERY SELECT true, 0, v_new_count, v_row.window_started_at;
END;
$$;

REVOKE ALL ON FUNCTION public.check_ai_rate_limit(TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_ai_rate_limit(TEXT, INT, INT) TO authenticated;


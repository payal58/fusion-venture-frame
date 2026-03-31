-- Extended profile (signup segmentation + founder profile)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS faculty TEXT,
  ADD COLUMN IF NOT EXISTS startup_idea_status BOOLEAN,
  ADD COLUMN IF NOT EXISTS program TEXT,
  ADD COLUMN IF NOT EXISTS degree_level TEXT,
  ADD COLUMN IF NOT EXISTS past_startups_count INT,
  ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT '{}'::text[];

-- Optional structured startup / idea (converges with questionnaire + context for AI)
CREATE TABLE IF NOT EXISTS public.founder_startup_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  startup_name TEXT,
  industry TEXT,
  problem_statement TEXT,
  target_customer TEXT,
  team_size INT,
  founder_structure TEXT,
  revenue_status TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT founder_startup_profiles_target_customer_chk CHECK (
    target_customer IS NULL OR target_customer IN ('B2B', 'B2C', 'both')
  ),
  CONSTRAINT founder_startup_profiles_founder_structure_chk CHECK (
    founder_structure IS NULL OR founder_structure IN ('solo', 'team')
  )
);

ALTER TABLE public.founder_startup_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Founders manage own startup profile" ON public.founder_startup_profiles;
CREATE POLICY "Founders manage own startup profile"
  ON public.founder_startup_profiles FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all startup profiles" ON public.founder_startup_profiles;
CREATE POLICY "Admins read all startup profiles"
  ON public.founder_startup_profiles FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Lightweight analytics for admin insights (page views, optional durations)
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  path TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  duration_ms INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_created ON public.analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user ON public.analytics_events(user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_type ON public.analytics_events(event_type);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert own analytics" ON public.analytics_events;
CREATE POLICY "Users insert own analytics"
  ON public.analytics_events FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own analytics" ON public.analytics_events;
CREATE POLICY "Users read own analytics"
  ON public.analytics_events FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all analytics" ON public.analytics_events;
CREATE POLICY "Admins read all analytics"
  ON public.analytics_events FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Signup: persist faculty + startup_idea_status from auth metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, faculty, startup_idea_status, role)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'faculty', '')), ''),
    CASE
      WHEN (NEW.raw_user_meta_data->>'startup_idea_status') = 'true' THEN TRUE
      WHEN (NEW.raw_user_meta_data->>'startup_idea_status') = 'false' THEN FALSE
      ELSE NULL
    END,
    'founder'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Run once in Supabase SQL Editor (projects created before admin submissions / meetings).
-- Full reference: database/schema.sql (includes matching RLS policies).

ALTER TABLE public.response_sets ADD COLUMN IF NOT EXISTS admin_feedback TEXT;
ALTER TABLE public.response_sets ADD COLUMN IF NOT EXISTS admin_feedback_at TIMESTAMPTZ;
ALTER TABLE public.response_sets ADD COLUMN IF NOT EXISTS admin_feedback_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.scheduled_meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  founder_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  response_set_id UUID REFERENCES public.response_sets(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 30,
  meeting_url TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_meetings_founder ON public.scheduled_meetings(founder_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_meetings_admin ON public.scheduled_meetings(admin_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_meetings_time ON public.scheduled_meetings(scheduled_at);

ALTER TABLE public.scheduled_meetings ENABLE ROW LEVEL SECURITY;

-- Policies below: skip any line that errors with "already exists".

CREATE POLICY "Admins can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'admin')
);

CREATE POLICY "Admins can read all response_sets" ON public.response_sets FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can update any response_sets" ON public.response_sets FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can read all responses" ON public.responses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can read all business_stage" ON public.business_stage FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Founders can read own meetings" ON public.scheduled_meetings FOR SELECT TO authenticated USING (auth.uid() = founder_id);

CREATE POLICY "Admins can read all meetings" ON public.scheduled_meetings FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can insert meetings" ON public.scheduled_meetings FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') AND admin_id = auth.uid()
);

CREATE POLICY "Admins can update meetings" ON public.scheduled_meetings FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can delete meetings" ON public.scheduled_meetings FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

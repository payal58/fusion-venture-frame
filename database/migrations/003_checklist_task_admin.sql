-- Checklist task admin feedback + meeting link to tasks (run in Supabase SQL Editor).

ALTER TABLE public.user_checklist_tasks ADD COLUMN IF NOT EXISTS admin_feedback TEXT;
ALTER TABLE public.user_checklist_tasks ADD COLUMN IF NOT EXISTS admin_feedback_at TIMESTAMPTZ;
ALTER TABLE public.user_checklist_tasks ADD COLUMN IF NOT EXISTS admin_feedback_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.scheduled_meetings ADD COLUMN IF NOT EXISTS user_task_id UUID REFERENCES public.user_checklist_tasks(id) ON DELETE SET NULL;

-- Policies (skip if already exists)
CREATE POLICY "Admins can read all user_checklist_tasks" ON public.user_checklist_tasks FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can update all user_checklist_tasks" ON public.user_checklist_tasks FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Admins can read all task_evidence" ON public.task_evidence FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

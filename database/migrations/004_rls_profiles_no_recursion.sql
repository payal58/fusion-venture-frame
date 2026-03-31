-- Fix: infinite recursion detected in policy for relation "profiles"
-- Cause: RLS policies that subquery public.profiles re-enter profiles policies.
-- Fix: SECURITY DEFINER helpers read profiles without RLS (table owner bypasses RLS).
-- Run in Supabase SQL Editor after prior migrations.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_consultant()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'consultant')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin_or_consultant() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_consultant() TO authenticated;

DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins manage questionnaires" ON public.questionnaires;
CREATE POLICY "Admins manage questionnaires" ON public.questionnaires FOR ALL TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins manage questions" ON public.questions;
CREATE POLICY "Admins manage questions" ON public.questions FOR ALL TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all business_stage" ON public.business_stage;
CREATE POLICY "Admins can read all business_stage" ON public.business_stage FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all response_sets" ON public.response_sets;
CREATE POLICY "Admins can read all response_sets" ON public.response_sets FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update any response_sets" ON public.response_sets;
CREATE POLICY "Admins can update any response_sets" ON public.response_sets FOR UPDATE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all responses" ON public.responses;
CREATE POLICY "Admins can read all responses" ON public.responses FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins manage checklist_templates" ON public.checklist_templates;
CREATE POLICY "Admins manage checklist_templates" ON public.checklist_templates FOR ALL TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all user_checklist_tasks" ON public.user_checklist_tasks;
CREATE POLICY "Admins can read all user_checklist_tasks" ON public.user_checklist_tasks FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update all user_checklist_tasks" ON public.user_checklist_tasks;
CREATE POLICY "Admins can update all user_checklist_tasks" ON public.user_checklist_tasks FOR UPDATE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all task_evidence" ON public.task_evidence;
CREATE POLICY "Admins can read all task_evidence" ON public.task_evidence FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins manage roadmap_templates" ON public.roadmap_templates;
CREATE POLICY "Admins manage roadmap_templates" ON public.roadmap_templates FOR ALL TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admin/consultant can insert resources" ON public.resources;
CREATE POLICY "Admin/consultant can insert resources" ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can update resources" ON public.resources;
CREATE POLICY "Admin/consultant can update resources" ON public.resources
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can delete resources" ON public.resources;
CREATE POLICY "Admin/consultant can delete resources" ON public.resources
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can read rag_documents" ON public.rag_documents;
CREATE POLICY "Admin/consultant can read rag_documents" ON public.rag_documents
  FOR SELECT TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can insert rag_documents" ON public.rag_documents;
CREATE POLICY "Admin/consultant can insert rag_documents" ON public.rag_documents
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can update rag_documents" ON public.rag_documents;
CREATE POLICY "Admin/consultant can update rag_documents" ON public.rag_documents
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can delete rag_documents" ON public.rag_documents;
CREATE POLICY "Admin/consultant can delete rag_documents" ON public.rag_documents
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can read rag_chunks" ON public.rag_chunks;
CREATE POLICY "Admin/consultant can read rag_chunks" ON public.rag_chunks
  FOR SELECT TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can insert rag_chunks" ON public.rag_chunks;
CREATE POLICY "Admin/consultant can insert rag_chunks" ON public.rag_chunks
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admin/consultant can delete rag_chunks" ON public.rag_chunks;
CREATE POLICY "Admin/consultant can delete rag_chunks" ON public.rag_chunks
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

DROP POLICY IF EXISTS "Admins can read all meetings" ON public.scheduled_meetings;
CREATE POLICY "Admins can read all meetings" ON public.scheduled_meetings FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert meetings" ON public.scheduled_meetings;
CREATE POLICY "Admins can insert meetings" ON public.scheduled_meetings FOR INSERT TO authenticated WITH CHECK (
  public.is_admin() AND admin_id = auth.uid()
);

DROP POLICY IF EXISTS "Admins can update meetings" ON public.scheduled_meetings;
CREATE POLICY "Admins can update meetings" ON public.scheduled_meetings FOR UPDATE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete meetings" ON public.scheduled_meetings;
CREATE POLICY "Admins can delete meetings" ON public.scheduled_meetings FOR DELETE TO authenticated USING (public.is_admin());

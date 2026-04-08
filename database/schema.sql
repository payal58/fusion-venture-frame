-- VentureFrame MVP Schema
-- Run this in Supabase SQL Editor

-- Enums
CREATE TYPE user_role AS ENUM ('founder', 'consultant', 'admin');
CREATE TYPE business_stage_name AS ENUM ('idea', 'validation', 'early_revenue', 'growth');
CREATE TYPE task_status AS ENUM ('pending', 'in_progress', 'submitted', 'approved', 'rejected');
CREATE TYPE submission_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE resource_type AS ENUM ('file', 'link', 'text');

-- RAG (pgvector)
-- Enable extensions (run once)
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE rag_doc_status AS ENUM ('uploaded', 'processing', 'ready', 'error');

-- Extend auth.users via profiles (public.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  role user_role NOT NULL DEFAULT 'founder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Consultant-Founder assignment (optional: which consultant reviews which founders)
CREATE TABLE public.consultant_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  founder_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(consultant_id, founder_id)
);

-- Questionnaires (e.g. "Startup Readiness v1")
CREATE TABLE public.questionnaires (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Questions belong to a questionnaire (ordered by order_index)
CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
  order_index INT NOT NULL DEFAULT 0,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'scale', -- scale, multiple_choice, text, etc.
  options JSONB, -- e.g. ["1","2","3","4","5"] or [{"label":"A","value":1}]
  max_score INT NOT NULL DEFAULT 5, -- max points for this question
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User's current business stage (result of last submission)
CREATE TABLE public.business_stage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
  stage business_stage_name NOT NULL,
  score INT NOT NULL CHECK (score >= 0 AND score <= 100),
  inferred_industry TEXT,
  stage_rationale TEXT,
  updated_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, questionnaire_id)
);

-- Response set per user per questionnaire (one "submission")
CREATE TABLE public.response_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | submitted
  submitted_at TIMESTAMPTZ,
  business_plan_text TEXT,
  business_plan_file_name TEXT,
  business_plan_storage_path TEXT,
  ai_followup_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_followup_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  admin_feedback TEXT,
  admin_feedback_at TIMESTAMPTZ,
  admin_feedback_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, questionnaire_id)
);

CREATE TABLE public.response_set_context_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_set_id UUID NOT NULL REFERENCES public.response_sets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_plan_text TEXT,
  business_plan_file_name TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.business_model_canvases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocks JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_feedback TEXT,
  ai_feedback_at TIMESTAMPTZ,
  feedback_snapshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_business_model_canvases_user ON public.business_model_canvases(user_id);

-- Admin-scheduled 1:1s with founders (optional link to questionnaire submission)
CREATE TABLE public.scheduled_meetings (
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

CREATE INDEX idx_scheduled_meetings_founder ON public.scheduled_meetings(founder_id);
CREATE INDEX idx_scheduled_meetings_admin ON public.scheduled_meetings(admin_id);
CREATE INDEX idx_scheduled_meetings_time ON public.scheduled_meetings(scheduled_at);

-- Individual question responses
CREATE TABLE public.responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_set_id UUID NOT NULL REFERENCES public.response_sets(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  value JSONB NOT NULL, -- number for scale, text for text, etc.
  score INT, -- computed score for this answer (for rule-based engine)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(response_set_id, question_id)
);

-- Checklist template tasks per stage (seed data)
CREATE TABLE public.checklist_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage business_stage_name NOT NULL,
  order_index INT NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User's checklist (generated from template when stage is set)
CREATE TABLE public.user_checklist_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.checklist_templates(id) ON DELETE CASCADE,
  status task_status NOT NULL DEFAULT 'pending',
  personalized_title TEXT,
  personalized_description TEXT,
  consultant_feedback TEXT,
  consultant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  admin_feedback TEXT,
  admin_feedback_at TIMESTAMPTZ,
  admin_feedback_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_feedback_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Optional link from meetings to a checklist task (column added after user_checklist_tasks exists)
ALTER TABLE public.scheduled_meetings
  ADD COLUMN IF NOT EXISTS user_task_id UUID REFERENCES public.user_checklist_tasks(id) ON DELETE SET NULL;

-- Evidence uploads for checklist tasks (Supabase Storage key or URL)
CREATE TABLE public.task_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_task_id UUID NOT NULL REFERENCES public.user_checklist_tasks(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  file_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Roadmap templates per stage
CREATE TABLE public.roadmap_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage business_stage_name NOT NULL,
  order_index INT NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  description TEXT,
  timeframe TEXT, -- e.g. "0-3 months"
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User's roadmap items (generated from template)
CREATE TABLE public.user_roadmap_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.roadmap_templates(id) ON DELETE CASCADE,
  completed BOOLEAN NOT NULL DEFAULT false,
  personalized_title TEXT,
  personalized_description TEXT,
  personalized_timeframe TEXT,
  subtasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Submission review (consultant approve/reject with comment)
CREATE TABLE public.submission_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_task_id UUID NOT NULL REFERENCES public.user_checklist_tasks(id) ON DELETE CASCADE,
  consultant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status submission_status NOT NULL,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_task_id)
);

-- Curated resources uploaded by admin/consultants (optionally stage-targeted)
CREATE TABLE public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type resource_type NOT NULL DEFAULT 'file',
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  industries TEXT[] NOT NULL DEFAULT '{}'::text[],
  stage business_stage_name, -- null = visible to all founders
  url TEXT, -- for link resources
  storage_bucket TEXT, -- e.g. 'resources'
  storage_path TEXT, -- storage object key
  file_name TEXT,
  mime_type TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Knowledge base documents for RAG
CREATE TABLE public.rag_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_name TEXT,
  mime_type TEXT,
  storage_bucket TEXT NOT NULL DEFAULT 'rag',
  storage_path TEXT NOT NULL,
  status rag_doc_status NOT NULL DEFAULT 'uploaded',
  error TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Embedded chunks
CREATE TABLE public.rag_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.rag_documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content TEXT NOT NULL,
  token_count INT,
  embedding vector(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, chunk_index)
);

-- Vector similarity function for RAG retrieval (pgvector cosine similarity)
CREATE OR REPLACE FUNCTION public.match_rag_chunks(
  query_embedding vector(1536),
  match_count INT DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  content TEXT,
  chunk_index INT,
  similarity FLOAT8
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    rc.id,
    rc.document_id,
    rc.content,
    rc.chunk_index,
    1 - (rc.embedding <=> query_embedding) AS similarity
  FROM public.rag_chunks rc
  ORDER BY rc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Indexes
CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_consultant_assignments_consultant ON public.consultant_assignments(consultant_id);
CREATE INDEX idx_consultant_assignments_founder ON public.consultant_assignments(founder_id);
CREATE INDEX idx_questions_questionnaire ON public.questions(questionnaire_id);
CREATE INDEX idx_response_sets_user ON public.response_sets(user_id);
CREATE INDEX idx_response_set_context_history_rs ON public.response_set_context_history(response_set_id, created_at DESC);
CREATE INDEX idx_responses_response_set ON public.responses(response_set_id);
CREATE INDEX idx_business_stage_user ON public.business_stage(user_id);
CREATE INDEX idx_checklist_templates_stage ON public.checklist_templates(stage);
CREATE INDEX idx_user_checklist_tasks_user ON public.user_checklist_tasks(user_id);
CREATE INDEX idx_user_roadmap_tasks_user ON public.user_roadmap_tasks(user_id);
CREATE INDEX idx_roadmap_templates_stage ON public.roadmap_templates(stage);
CREATE INDEX idx_resources_stage ON public.resources(stage);
CREATE INDEX idx_rag_documents_created_at ON public.rag_documents(created_at);
CREATE INDEX idx_rag_chunks_document ON public.rag_chunks(document_id);
CREATE INDEX idx_rag_chunks_embedding ON public.rag_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Role checks for RLS (SECURITY DEFINER bypasses RLS; avoids infinite recursion when policies subquery profiles)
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

-- RLS (simplified: enable RLS and allow authenticated reads/writes for MVP; tighten per-role in production)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultant_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaires ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_set_context_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_checklist_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roadmap_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rag_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_model_canvases ENABLE ROW LEVEL SECURITY;

-- Policies: allow authenticated users to read/write their own data; consultants see assigned founders; admins see all
CREATE POLICY "Admins can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Consultants can read assignments" ON public.consultant_assignments FOR SELECT USING (
  auth.uid() = consultant_id OR auth.uid() = founder_id
);

CREATE POLICY "Anyone authenticated can read active questionnaires" ON public.questionnaires FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage questionnaires" ON public.questionnaires FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Anyone authenticated can read questions" ON public.questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage questions" ON public.questions FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Users can read own business_stage" ON public.business_stage FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can read all business_stage" ON public.business_stage FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Service can insert business_stage" ON public.business_stage FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own response_sets" ON public.response_sets FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can read own response_set_context_history" ON public.response_set_context_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own response_set_context_history" ON public.response_set_context_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can read all response_set_context_history" ON public.response_set_context_history FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Users can update own response_set_context_history" ON public.response_set_context_history
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own business_model_canvas" ON public.business_model_canvases
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can read all business_model_canvas" ON public.business_model_canvases
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can read all response_sets" ON public.response_sets FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admins can update any response_sets" ON public.response_sets FOR UPDATE TO authenticated USING (public.is_admin());

CREATE POLICY "Users can CRUD own responses" ON public.responses FOR ALL USING (
  EXISTS (SELECT 1 FROM public.response_sets rs WHERE rs.id = response_set_id AND rs.user_id = auth.uid())
);

CREATE POLICY "Admins can read all responses" ON public.responses FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Anyone can read checklist_templates" ON public.checklist_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage checklist_templates" ON public.checklist_templates FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Users can read own user_checklist_tasks" ON public.user_checklist_tasks FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own user_checklist_tasks" ON public.user_checklist_tasks FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert user_checklist_tasks for self" ON public.user_checklist_tasks FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own user_checklist_tasks" ON public.user_checklist_tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Consultants can read/update assigned user_checklist_tasks" ON public.user_checklist_tasks FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.consultant_assignments ca WHERE ca.founder_id = user_checklist_tasks.user_id AND ca.consultant_id = auth.uid())
);
CREATE POLICY "Consultants can update assigned tasks for review" ON public.user_checklist_tasks FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.consultant_assignments ca WHERE ca.founder_id = user_checklist_tasks.user_id AND ca.consultant_id = auth.uid())
);

CREATE POLICY "Admins can read all user_checklist_tasks" ON public.user_checklist_tasks FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admins can update all user_checklist_tasks" ON public.user_checklist_tasks FOR UPDATE TO authenticated USING (public.is_admin());

CREATE POLICY "Users can CRUD own task_evidence" ON public.task_evidence FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_checklist_tasks ut WHERE ut.id = user_task_id AND ut.user_id = auth.uid())
);

CREATE POLICY "Admins can read all task_evidence" ON public.task_evidence FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Anyone can read roadmap_templates" ON public.roadmap_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage roadmap_templates" ON public.roadmap_templates FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Users can read own user_roadmap_tasks" ON public.user_roadmap_tasks FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Consultants can manage submission_reviews for assigned" ON public.submission_reviews FOR ALL USING (
  consultant_id = auth.uid() OR
  EXISTS (SELECT 1 FROM public.user_checklist_tasks ut JOIN public.consultant_assignments ca ON ca.founder_id = ut.user_id WHERE ut.id = user_task_id AND ca.consultant_id = auth.uid())
);

-- Resources policies
CREATE POLICY "Founders can read resources" ON public.resources
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admin/consultant can insert resources" ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can update resources" ON public.resources
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can delete resources" ON public.resources
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

-- RAG policies
CREATE POLICY "Admin/consultant can read rag_documents" ON public.rag_documents
  FOR SELECT TO authenticated
  USING (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can insert rag_documents" ON public.rag_documents
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can update rag_documents" ON public.rag_documents
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can delete rag_documents" ON public.rag_documents
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can read rag_chunks" ON public.rag_chunks
  FOR SELECT TO authenticated
  USING (public.is_admin_or_consultant());

-- Founders need read access to chunks for personalized generation.
-- In a production system, you would typically restrict by stage/tags.
CREATE POLICY "Founders can read rag_chunks" ON public.rag_chunks
  FOR SELECT TO authenticated
  USING (true);

-- Scheduled meetings (admin ↔ founder)
CREATE POLICY "Founders can read own meetings" ON public.scheduled_meetings FOR SELECT TO authenticated USING (auth.uid() = founder_id);

CREATE POLICY "Admins can read all meetings" ON public.scheduled_meetings FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admins can insert meetings" ON public.scheduled_meetings FOR INSERT TO authenticated WITH CHECK (
  public.is_admin() AND admin_id = auth.uid()
);

CREATE POLICY "Admins can update meetings" ON public.scheduled_meetings FOR UPDATE TO authenticated USING (public.is_admin());

CREATE POLICY "Admins can delete meetings" ON public.scheduled_meetings FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Admin/consultant can insert rag_chunks" ON public.rag_chunks
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_consultant());

CREATE POLICY "Admin/consultant can delete rag_chunks" ON public.rag_chunks
  FOR DELETE TO authenticated
  USING (public.is_admin_or_consultant());

-- Trigger: create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', 'founder');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

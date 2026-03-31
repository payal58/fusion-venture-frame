export type UserRole = 'founder' | 'consultant' | 'admin';
export type BusinessStageName = 'idea' | 'validation' | 'early_revenue' | 'growth';
export type TaskStatus = 'pending' | 'in_progress' | 'submitted' | 'approved' | 'rejected';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  faculty?: string | null;
  startup_idea_status?: boolean | null;
  program?: string | null;
  degree_level?: string | null;
  past_startups_count?: number | null;
  skills?: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface FounderStartupProfile {
  user_id: string;
  startup_name: string | null;
  industry: string | null;
  problem_statement: string | null;
  target_customer: string | null;
  team_size: number | null;
  founder_structure: string | null;
  revenue_status: string | null;
  updated_at: string;
}

export interface Questionnaire {
  id: string;
  title: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Question {
  id: string;
  questionnaire_id: string;
  order_index: number;
  question_text: string;
  question_type: string;
  options: unknown;
  max_score: number;
  created_at: string;
  updated_at: string;
}

export interface ResponseSet {
  id: string;
  user_id: string;
  questionnaire_id: string;
  status: 'draft' | 'submitted';
  submitted_at: string | null;
  business_plan_text?: string | null;
  business_plan_file_name?: string | null;
  business_plan_storage_path?: string | null;
  ai_followup_questions?: unknown[];
  ai_followup_answers?: Record<string, string | string[]>;
  admin_feedback?: string | null;
  admin_feedback_at?: string | null;
  admin_feedback_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export interface ScheduledMeeting {
  id: string;
  founder_id: string;
  admin_id: string;
  response_set_id: string | null;
  scheduled_at: string;
  duration_minutes: number;
  meeting_url: string | null;
  notes: string | null;
  status: MeetingStatus;
  created_at: string;
}

export interface Response {
  id: string;
  response_set_id: string;
  question_id: string;
  value: unknown;
  score: number | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessStage {
  id: string;
  user_id: string;
  questionnaire_id: string;
  stage: BusinessStageName;
  score: number;
  inferred_industry?: string | null;
  stage_rationale?: string | null;
  submitted_at: string;
  created_at: string;
}

export interface ChecklistTemplate {
  id: string;
  stage: BusinessStageName;
  order_index: number;
  title: string;
  description: string | null;
  created_at: string;
}

export interface UserChecklistTask {
  id: string;
  user_id: string;
  template_id: string;
  status: TaskStatus;
  consultant_feedback: string | null;
  consultant_id: string | null;
  reviewed_at: string | null;
  admin_feedback_sent_at?: string | null;
  created_at: string;
  updated_at: string;
  checklist_templates?: ChecklistTemplate;
}

export interface RoadmapTemplate {
  id: string;
  stage: BusinessStageName;
  order_index: number;
  title: string;
  description: string | null;
  timeframe: string | null;
  created_at: string;
}

export interface UserRoadmapTask {
  id: string;
  user_id: string;
  template_id: string;
  completed: boolean;
  personalized_title?: string | null;
  personalized_description?: string | null;
  personalized_timeframe?: string | null;
  subtasks?: string[];
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  roadmap_templates?: RoadmapTemplate;
}

export interface TaskEvidence {
  id: string;
  user_task_id: string;
  storage_path: string;
  file_name: string | null;
  created_at: string;
}

export type ResourceType = 'file' | 'link' | 'text';

export interface Resource {
  id: string;
  type: ResourceType;
  title: string;
  description: string | null;
  category?: string | null;
  tags?: string[];
  industries?: string[];
  stage: BusinessStageName | null;
  url: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  created_by: string | null;
  created_at: string;
}

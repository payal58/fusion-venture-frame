import type { SupabaseClient } from '@supabase/supabase-js';
import { AiError } from '@/lib/ai-errors';
import { generateJsonWithGemini, getGeminiModel } from '@/lib/gemini';

/** Remove AI-generated checklist items the founder never started (pending). Keeps in_progress, submitted, approved, rejected. */
export async function deleteNotStartedAiChecklistTasks(supabase: SupabaseClient, userId: string): Promise<void> {
  const { error } = await supabase
    .from('user_checklist_tasks')
    .delete()
    .eq('user_id', userId)
    .eq('status', 'pending')
    .is('template_id', null);
  if (error) throw new Error(error.message);
}

export type AiMcq = { id: string; question: string; options: { id: string; label: string }[] };

export type AiGeneratedPlan = {
  inferred_industry?: string;
  stage_rationale?: string;
  checklist?: { key: string; title: string; description: string }[];
  roadmap?: { key: string; title: string; description: string; timeframe?: string; subtasks?: string[] }[];
};

export async function generatePlanWithGemini(input: {
  stage: string;
  score: number;
  businessPlanText: string;
  startupProfileText?: string;
  profileHints?: string;
  followupQuestions: AiMcq[];
  followupAnswers: Record<string, string | string[]>;
  snapshotArchive: string;
  existingChecklist: {
    ai_key: string | null;
    title: string | null;
    description: string | null;
    status: string;
    evidence_count: number;
  }[];
  existingRoadmap: { ai_key: string | null; title: string | null; description: string | null; completed: boolean }[];
}): Promise<AiGeneratedPlan> {
  if (!process.env.GEMINI_API_KEY) {
    throw new AiError('GEMINI_NOT_CONFIGURED', 'GEMINI_API_KEY is not configured on the server');
  }
  if (!getGeminiModel()) {
    throw new AiError('GEMINI_INIT_FAILED', 'Could not initialize Gemini for checklist generation');
  }
  const startupBlock = input.startupProfileText?.trim()
    ? `startup_profile_structured:\n${input.startupProfileText.trim()}`
    : 'startup_profile_structured:\n(none — founder has not filled the startup profile yet)';
  const hintsBlock = input.profileHints?.trim()
    ? `segmentation_hints:\n${input.profileHints.trim()}`
    : 'segmentation_hints:\n(none)';

  const prompt = `
You are a startup execution coach.
Create a SIMPLE, founder-friendly checklist + roadmap from the founder's stage + business context + MCQ follow-up answers + structured startup profile (if any).
Avoid jargon. Keep tasks action-oriented and measurable.
Checklist tasks should feel like the UI checklist cards (short title, 1-2 sentence description).

Return STRICT JSON with this exact shape:
{
  "inferred_industry":"...",
  "stage_rationale":"...",
  "checklist":[{"key":"stable_snake_case_key","title":"...","description":"..."}],
  "roadmap":[{"key":"stable_snake_case_key","title":"...","description":"...","timeframe":"0-3 weeks|1-2 months|quarter","subtasks":["...","..."]}]
}

Context:
stage: ${input.stage}
score: ${input.score}
business_plan_text:
${input.businessPlanText || '(none)'}

${startupBlock}

${hintsBlock}

snapshot_archive:
${input.snapshotArchive || '(none)'}

followup_mcq_questions:
${JSON.stringify(input.followupQuestions)}

followup_mcq_answers:
${JSON.stringify(input.followupAnswers)}

Existing checklist tasks (KEEP them; do not repeat; respect progress):
${JSON.stringify(input.existingChecklist)}

Existing roadmap items (KEEP them; do not repeat):
${JSON.stringify(input.existingRoadmap)}

Checklist requirements:
- Generate 6-10 tasks total, but ONLY include NEW tasks that are not already present in existing checklist (compare by key/meaning)
- Each description includes what to do + what proof to upload (e.g., "Upload: screenshot / doc / metric")
- Keep titles < 70 chars
- Keys must be stable across retakes (e.g., "define_icp", "launch_landing_page", "run_10_interviews")
- Use startup_profile_structured and segmentation_hints to tailor tasks when present.

Roadmap requirements:
- Generate 3-6 milestones total, but ONLY include NEW milestones not already present (compare by key/meaning)
- Each milestone has 3-6 subtasks (short phrases)
`;
  try {
    return await generateJsonWithGemini<AiGeneratedPlan>(prompt);
  } catch (e) {
    if (e instanceof AiError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    throw new AiError('CHECKLIST_PLAN_GENERATION_FAILED', 'AI checklist generation failed', msg);
  }
}

export type ExistingChecklistRow = {
  id: string;
  status: string;
  ai_key: string | null;
  title: string | null;
  description: string | null;
  personalized_title: string | null;
  personalized_description: string | null;
};

export type ExistingRoadmapRow = {
  id?: string;
  completed: boolean;
  ai_key: string | null;
  title: string | null;
  description: string | null;
  personalized_title: string | null;
  personalized_description: string | null;
};

export async function persistAiGeneratedPlan(
  supabase: SupabaseClient,
  opts: {
    userId: string;
    responseSetId: string;
    questionnaireId: string;
    finalPlan: AiGeneratedPlan | null;
    existingChecklistRows: ExistingChecklistRow[];
    existingRoadmapRows: ExistingRoadmapRow[];
  }
): Promise<void> {
  const { userId, responseSetId, questionnaireId, finalPlan, existingChecklistRows, existingRoadmapRows } = opts;

  if (finalPlan?.inferred_industry || finalPlan?.stage_rationale) {
    await supabase
      .from('business_stage')
      .update({
        inferred_industry: finalPlan.inferred_industry?.trim() || null,
        stage_rationale: finalPlan.stage_rationale?.trim() || null,
      })
      .eq('user_id', userId)
      .eq('questionnaire_id', questionnaireId);
  }

  const existingKeys = new Set(
    existingChecklistRows.map((r) => r.ai_key).filter((k): k is string => Boolean(k))
  );
  const newChecklist = (finalPlan?.checklist ?? [])
    .map((t) => ({
      key: String(t.key ?? '').trim(),
      title: String(t.title ?? '').trim(),
      description: String(t.description ?? '').trim(),
    }))
    .filter((t) => t.key.length > 0 && t.title.length > 0 && !existingKeys.has(t.key))
    .slice(0, 20);

  if (newChecklist.length > 0) {
    const baseIndex = existingChecklistRows.length;
    await supabase.from('user_checklist_tasks').insert(
      newChecklist.map((t, i) => ({
        user_id: userId,
        template_id: null,
        status: 'pending',
        ai_key: t.key,
        title: t.title,
        description: t.description || null,
        order_index: baseIndex + i,
        source_response_set_id: responseSetId,
      }))
    );
  }

  const existingRoadmapKeys = new Set(
    existingRoadmapRows.map((r) => r.ai_key).filter((k): k is string => Boolean(k))
  );
  const newRoadmap = (finalPlan?.roadmap ?? [])
    .map((r) => ({
      key: String(r.key ?? '').trim(),
      title: String(r.title ?? '').trim(),
      description: String(r.description ?? '').trim(),
      timeframe: String(r.timeframe ?? '').trim(),
      subtasks: Array.isArray(r.subtasks) ? r.subtasks.map((s) => String(s).trim()).filter(Boolean).slice(0, 8) : [],
    }))
    .filter((r) => r.key.length > 0 && r.title.length > 0 && !existingRoadmapKeys.has(r.key))
    .slice(0, 20);

  if (newRoadmap.length > 0) {
    const baseIndex = existingRoadmapRows.length;
    await supabase.from('user_roadmap_tasks').insert(
      newRoadmap.map((r, i) => ({
        user_id: userId,
        template_id: null,
        completed: false,
        ai_key: r.key,
        title: r.title,
        description: r.description || null,
        timeframe: r.timeframe || null,
        order_index: baseIndex + i,
        subtasks: r.subtasks,
        source_response_set_id: responseSetId,
      }))
    );
  }
}

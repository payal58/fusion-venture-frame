import { claimQueuedJobs, markJobFailed, markJobSucceeded, type AiJobRow } from '@/lib/ai-jobs';
import { logEvent } from '@/lib/logger';
import { createServiceRoleSupabaseClient } from '@/lib/supabase-server';
import { AiError } from '@/lib/ai-errors';
import { generateAdaptiveQuestionnaireJson, normalizeMcqList } from '@/lib/adaptive-assessment';
import {
  deleteNotStartedAiChecklistTasks,
  generatePlanWithGemini,
  persistAiGeneratedPlan,
  type AiMcq,
  type ExistingChecklistRow,
  type ExistingRoadmapRow,
} from '@/lib/ai-checklist-plan';
import { getMergedFounderContextForAi } from '@/lib/founder-context';

async function runFollowupsGenerate(job: AiJobRow) {
  const payload = (job.payload ?? {}) as { response_set_id?: string };
  const responseSetId = (payload.response_set_id ?? '').trim();
  if (!responseSetId) throw new Error('Missing response_set_id');

  const supabase = createServiceRoleSupabaseClient();
  if (!supabase) throw new Error('Service role client not configured.');

  const { data: rs } = await supabase
    .from('response_sets')
    .select('id, user_id, business_plan_text, ai_followup_questions, ai_followup_answers, status')
    .eq('id', responseSetId)
    .maybeSingle();

  if (!rs) throw new Error('Response set not found');
  if ((rs as any).user_id !== job.user_id) throw new Error('Response set ownership mismatch');
  if ((rs as any).status !== 'draft') {
    // Don't mutate a submitted response set.
    return { skipped: true, reason: 'NOT_DRAFT' };
  }

  // If questions already exist, do NOT overwrite them (prevents late-arriving jobs from wiping answers).
  const existingQs = Array.isArray((rs as any).ai_followup_questions) ? ((rs as any).ai_followup_questions as unknown[]) : [];
  if (existingQs.length > 0) {
    return { questions: existingQs };
  }

  const draftContext = String((rs as any).business_plan_text ?? '').trim();
  if (!draftContext) throw new Error('Missing draft context');

  const generated = await generateAdaptiveQuestionnaireJson({
    businessContext: draftContext.slice(0, 12000),
    snapshotArchive: '(async runner)',
  });
  const normalized = normalizeMcqList({ questions: generated.questions }, 8);
  const deduped = normalized
    .filter((q, idx, arr) => arr.findIndex((x) => x.question.toLowerCase() === q.question.toLowerCase()) === idx)
    .slice(0, 6);

  if (deduped.length < 4) throw new Error('INSUFFICIENT_QUESTIONS');

  const { error } = await supabase
    .from('response_sets')
    .update({ ai_followup_questions: deduped, updated_at: new Date().toISOString() })
    .eq('id', responseSetId)
    .eq('user_id', job.user_id)
    .eq('status', 'draft')
    // Extra guard: only set if still empty at write-time.
    .eq('ai_followup_questions', '[]');
  if (error) throw new Error(error.message);

  return { questions: deduped };
}

async function runChecklistSync(job: AiJobRow) {
  const supabase = createServiceRoleSupabaseClient();
  if (!supabase) throw new Error('Service role client not configured.');

  const { data: latestRs } = await supabase
    .from('response_sets')
    .select('id, questionnaire_id, business_plan_text, ai_followup_questions, ai_followup_answers, status, submitted_at')
    .eq('user_id', job.user_id)
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latestRs) throw new Error('NO_SUBMISSION');

  const questionnaireId = String((latestRs as any).questionnaire_id ?? '');
  const { data: stageRow } = await supabase
    .from('business_stage')
    .select('stage, score')
    .eq('user_id', job.user_id)
    .eq('questionnaire_id', questionnaireId)
    .maybeSingle();
  if (!stageRow) throw new Error('NO_STAGE');

  const stage = String((stageRow as any).stage);
  const score = Number((stageRow as any).score);

  const followupQuestions = Array.isArray((latestRs as any).ai_followup_questions)
    ? (((latestRs as any).ai_followup_questions ?? []) as AiMcq[]).filter(
        (q: any) => typeof q?.id === 'string' && typeof q?.question === 'string' && Array.isArray(q?.options)
      )
    : [];

  const followupAnswers = ((latestRs as any).ai_followup_answers ?? {}) as Record<string, string | string[]>;

  await deleteNotStartedAiChecklistTasks(supabase, job.user_id);

  const [{ data: existingChecklistRows }, { data: existingRoadmapRows }, founderCtx] = await Promise.all([
    supabase
      .from('user_checklist_tasks')
      .select('id, status, ai_key, title, description, personalized_title, personalized_description')
      .eq('user_id', job.user_id)
      .order('order_index', { ascending: true })
      .limit(200),
    supabase
      .from('user_roadmap_tasks')
      .select('id, completed, ai_key, title, description, personalized_title, personalized_description')
      .eq('user_id', job.user_id)
      .order('order_index', { ascending: true })
      .limit(200),
    getMergedFounderContextForAi(supabase, job.user_id),
  ]);

  const existingChecklist = (existingChecklistRows ?? []).map((r: any) => ({
    ai_key: r.ai_key,
    title: r.personalized_title ?? r.title,
    description: r.personalized_description ?? r.description,
    status: r.status,
    evidence_count: 0,
  }));
  const existingRoadmap = (existingRoadmapRows ?? []).map((r: any) => ({
    ai_key: r.ai_key,
    title: r.personalized_title ?? r.title,
    description: r.personalized_description ?? r.description,
    completed: r.completed,
  }));

  const aiPlan = await generatePlanWithGemini({
    stage,
    score,
    businessPlanText: String((latestRs as any).business_plan_text ?? ''),
    startupProfileText: founderCtx.startupProfileText,
    profileHints: founderCtx.profileHints,
    followupQuestions,
    followupAnswers,
    snapshotArchive: '(async runner)',
    existingChecklist,
    existingRoadmap,
  });

  await persistAiGeneratedPlan(supabase, {
    userId: job.user_id,
    responseSetId: String((latestRs as any).id),
    questionnaireId,
    finalPlan: aiPlan,
    existingChecklistRows: (existingChecklistRows ?? []) as ExistingChecklistRow[],
    existingRoadmapRows: (existingRoadmapRows ?? []) as ExistingRoadmapRow[],
  });

  return { checklist_new: (aiPlan?.checklist ?? []).length, roadmap_new: (aiPlan?.roadmap ?? []).length };
}

export async function runAiJobsOnce(max = 5): Promise<Array<{ id: string; ok: boolean; error?: string }>> {
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  const { jobs, error } = await claimQueuedJobs(max);
  if (error) throw new Error(error);

  for (const job of jobs) {
    try {
      logEvent('info', 'ai_job_run_start', { jobId: job.id, jobType: job.job_type, userId: job.user_id });
      let result: unknown;
      if (job.job_type === 'followups_generate') result = await runFollowupsGenerate(job);
      else if (job.job_type === 'checklist_sync') result = await runChecklistSync(job);
      else throw new Error(`Unsupported job_type: ${job.job_type}`);
      await markJobSucceeded(job.id, result);
      results.push({ id: job.id, ok: true });
    } catch (e) {
      const msg =
        e instanceof AiError
          ? `${e.code}: ${e.detail ?? e.message}`
          : e instanceof Error
            ? e.message
            : String(e);
      await markJobFailed(job.id, msg);
      results.push({ id: job.id, ok: false, error: msg });
    }
  }

  return results;
}


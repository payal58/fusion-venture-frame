import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { jsonAiFailure, jsonAiSuccess, enforceAiRateLimit } from '@/lib/api-ai-route';
import { logEvent } from '@/lib/logger';
import { getStageFromScore, calculateTotalScore } from '@/lib/stage-engine';
import {
  deleteNotStartedAiChecklistTasks,
  generatePlanWithGemini,
  persistAiGeneratedPlan,
  type AiMcq,
  type ExistingChecklistRow,
  type ExistingRoadmapRow,
} from '@/lib/ai-checklist-plan';
import { getMergedFounderContextForAi } from '@/lib/founder-context';
import { scoreAssessmentWithGemini, type AdaptiveMcq } from '@/lib/adaptive-assessment';
import type { BusinessStageName } from '@/lib/types';

export async function POST(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await enforceAiRateLimit(supabase, 'submit', user.id);
  if (rl) return rl;

  const body = (await request.json()) as {
    response_set_id?: string;
    followup_questions?: AiMcq[];
    followup_answers?: Record<string, string | string[]>;
  };
  const { response_set_id } = body;
  if (!response_set_id) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const { data: responseSet, error: rsError } = await supabase
    .from('response_sets')
    .select('*, business_plan_text, ai_followup_answers')
    .eq('id', response_set_id)
    .eq('user_id', user.id)
    .single();

  if (rsError || !responseSet) {
    return NextResponse.json({ error: 'Response set not found' }, { status: 404 });
  }
  if (responseSet.status === 'submitted') {
    const { data: existingStage } = await supabase
      .from('business_stage')
      .select('stage, score, inferred_industry, stage_rationale')
      .eq('user_id', user.id)
      .eq('questionnaire_id', responseSet.questionnaire_id)
      .maybeSingle();
    return NextResponse.json({
      success: true,
      stage: existingStage?.stage ?? null,
      score: existingStage?.score ?? null,
      inferred_industry: existingStage?.inferred_industry ?? null,
      stage_rationale: existingStage?.stage_rationale ?? null,
      already_submitted: true,
    });
  }

  const { data: responses, error: resError } = await supabase
    .from('responses')
    .select('question_id, value')
    .eq('response_set_id', response_set_id);

  if (resError) {
    return NextResponse.json({ error: resError.message }, { status: 500 });
  }

  const followupAnswers =
    body.followup_answers ??
    (((responseSet as { ai_followup_answers?: Record<string, string | string[]> | null }).ai_followup_answers as Record<
      string,
      string | string[]
    >) ?? {});

  const followupQuestions: AiMcq[] = Array.isArray(body.followup_questions)
    ? body.followup_questions.filter(
        (q) => typeof q?.id === 'string' && typeof q?.question === 'string' && Array.isArray(q?.options)
      )
    : Array.isArray((responseSet as { ai_followup_questions?: unknown }).ai_followup_questions)
      ? (((responseSet as { ai_followup_questions?: unknown[] }).ai_followup_questions ?? []) as unknown[])
          .map((q) => q as AiMcq)
          .filter((q) => typeof q?.id === 'string' && typeof q?.question === 'string' && Array.isArray(q?.options))
      : [];

  const questionIds = [...new Set((responses ?? []).map((r: { question_id: string }) => r.question_id))];
  const { data: questions } = await supabase.from('questions').select('id, max_score').in('id', questionIds);
  const maxScoreByQuestion = Object.fromEntries(
    (questions ?? []).map((q: { id: string; max_score: number }) => [q.id, q.max_score ?? 5])
  );

  const dbAnswers = (responses ?? []).map((r: { question_id: string; value: unknown }) => ({
    value: r.value,
    max_score: maxScoreByQuestion[r.question_id] ?? 5,
  }));
  const hasDbScores = dbAnswers.length > 0;

  const { data: histRows } = await supabase
    .from('response_set_context_history')
    .select('business_plan_text, business_plan_file_name, notes, created_at')
    .eq('user_id', user.id)
    .eq('response_set_id', response_set_id)
    .order('created_at', { ascending: false })
    .limit(1);

  const latestHist = (histRows ?? [])[0] as
    | { business_plan_text?: string | null; business_plan_file_name?: string | null; notes?: string | null; created_at?: string }
    | undefined;
  const snapshotArchive = latestHist
    ? [
        latestHist.business_plan_text?.trim() ? `text:${latestHist.business_plan_text.trim().slice(0, 5000)}` : null,
        latestHist.notes?.trim() ? `notes:${latestHist.notes.trim().slice(0, 2000)}` : null,
        latestHist.business_plan_file_name ? `file:${latestHist.business_plan_file_name}` : null,
        latestHist.created_at ? `at:${latestHist.created_at}` : null,
      ]
        .filter(Boolean)
        .join(' | ')
    : '';

  let score: number;
  let stage: BusinessStageName;
  let inferredIndustry: string | null = null;
  let stageRationaleInternal: string | null = null;

  if (hasDbScores) {
    score = Math.min(100, calculateTotalScore(dbAnswers));
    stage = getStageFromScore(score);
  } else {
    const flatAnswers: Record<string, string> = {};
    for (const [k, v] of Object.entries(followupAnswers)) {
      flatAnswers[k] = Array.isArray(v) ? v[0] ?? '' : String(v ?? '');
    }
    const allAnswered =
      followupQuestions.length > 0 &&
      followupQuestions.every((q) => (flatAnswers[q.id] ?? '').trim().length > 0);
    if (!allAnswered) {
      return NextResponse.json(
        { error: 'Generate and answer all personalized questions before submitting.' },
        { status: 400 }
      );
    }
    try {
      logEvent('info', 'questionnaire_submit_score_start', { userId: user.id, stage: 'gemini_score' });
      const businessContext = ((responseSet as { business_plan_text?: string | null }).business_plan_text ?? '').trim();
      const gemini = await scoreAssessmentWithGemini({
        businessContext: businessContext || snapshotArchive.slice(0, 8000),
        questions: followupQuestions as AdaptiveMcq[],
        answers: flatAnswers,
        snapshotArchive,
      });
      score = gemini.score;
      stage = gemini.stage;
      inferredIndustry = gemini.inferred_industry;
      stageRationaleInternal = gemini.stage_rationale;
      logEvent('info', 'questionnaire_submit_score_ok', { userId: user.id, stage: 'gemini_score', success: true });
    } catch (e) {
      return jsonAiFailure('questionnaire_submit_score_failed', user.id, 'gemini_score', e, 502);
    }
  }

  const now = new Date().toISOString();

  await supabase
    .from('response_sets')
    .update({
      status: 'submitted',
      submitted_at: now,
      updated_at: now,
      ai_followup_questions: followupQuestions,
      ai_followup_answers: followupAnswers,
    })
    .eq('id', response_set_id)
    .eq('user_id', user.id);

  const stageRow: Record<string, unknown> = {
    user_id: user.id,
    questionnaire_id: responseSet.questionnaire_id,
    stage,
    score,
    submitted_at: now,
  };
  if (!hasDbScores) {
    stageRow.inferred_industry = inferredIndustry;
    stageRow.stage_rationale = stageRationaleInternal;
  }

  const { error: stageError } = await supabase.from('business_stage').upsert(stageRow, {
    onConflict: 'user_id,questionnaire_id',
  });

  if (stageError) {
    return NextResponse.json({ error: stageError.message }, { status: 500 });
  }

  try {
    await deleteNotStartedAiChecklistTasks(supabase, user.id);
    logEvent('info', 'questionnaire_submit_pending_cleared', { userId: user.id, stage: 'checklist_prune' });
  } catch (e) {
    logEvent('error', 'questionnaire_submit_pending_clear_failed', {
      userId: user.id,
      stage: 'checklist_prune',
      detail: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Could not refresh checklist tasks.', code: 'CHECKLIST_PRUNE_FAILED' },
      { status: 500 }
    );
  }

  const [{ data: existingChecklistRows }, { data: existingRoadmapRows }, founderCtx] = await Promise.all([
    supabase
      .from('user_checklist_tasks')
      .select('id, status, ai_key, title, description, personalized_title, personalized_description')
      .eq('user_id', user.id)
      .order('order_index', { ascending: true })
      .limit(200),
    supabase
      .from('user_roadmap_tasks')
      .select('id, completed, ai_key, title, description, personalized_title, personalized_description')
      .eq('user_id', user.id)
      .order('order_index', { ascending: true })
      .limit(200),
    getMergedFounderContextForAi(supabase, user.id),
  ]);

  const checklistIds = (existingChecklistRows ?? []).map((r) => (r as { id: string }).id);
  const { data: evidenceRows } =
    checklistIds.length > 0
      ? await supabase.from('task_evidence').select('id, user_task_id').in('user_task_id', checklistIds)
      : { data: [] as unknown[] };

  const evCount = new Map<string, number>();
  for (const e of evidenceRows ?? []) {
    const tid = (e as { user_task_id: string }).user_task_id;
    evCount.set(tid, (evCount.get(tid) ?? 0) + 1);
  }

  const existingChecklist = (existingChecklistRows ?? []).map((r) => {
    const row = r as unknown as {
      id: string;
      status: string;
      ai_key: string | null;
      title: string | null;
      description: string | null;
      personalized_title: string | null;
      personalized_description: string | null;
    };
    return {
      ai_key: row.ai_key,
      title: row.personalized_title ?? row.title,
      description: row.personalized_description ?? row.description,
      status: row.status,
      evidence_count: evCount.get(row.id) ?? 0,
    };
  });

  const existingRoadmap = (existingRoadmapRows ?? []).map((r) => {
    const row = r as unknown as {
      completed: boolean;
      ai_key: string | null;
      title: string | null;
      description: string | null;
      personalized_title: string | null;
      personalized_description: string | null;
    };
    return {
      ai_key: row.ai_key,
      title: row.personalized_title ?? row.title,
      description: row.personalized_description ?? row.description,
      completed: row.completed,
    };
  });

  let aiPlan;
  try {
    logEvent('info', 'questionnaire_submit_checklist_ai_start', { userId: user.id, stage: 'checklist_ai' });
    aiPlan = await generatePlanWithGemini({
      stage,
      score,
      businessPlanText: (responseSet as { business_plan_text?: string | null }).business_plan_text ?? '',
      startupProfileText: founderCtx.startupProfileText,
      profileHints: founderCtx.profileHints,
      followupQuestions,
      followupAnswers,
      snapshotArchive,
      existingChecklist,
      existingRoadmap,
    });
  } catch (e) {
    return jsonAiFailure('questionnaire_submit_checklist_ai_failed', user.id, 'checklist_ai', e, 502, {
      assessment_submitted: true,
      stage_persisted: true,
    });
  }

  try {
    await persistAiGeneratedPlan(supabase, {
      userId: user.id,
      responseSetId: response_set_id,
      questionnaireId: responseSet.questionnaire_id as string,
      finalPlan: aiPlan,
      existingChecklistRows: (existingChecklistRows ?? []) as ExistingChecklistRow[],
      existingRoadmapRows: (existingRoadmapRows ?? []) as ExistingRoadmapRow[],
    });
    jsonAiSuccess('questionnaire_submit_persist_ok', user.id, 'persist', {
      checklist_new: (aiPlan?.checklist ?? []).length,
      roadmap_new: (aiPlan?.roadmap ?? []).length,
    });
  } catch (e) {
    logEvent('error', 'questionnaire_submit_persist_failed', {
      userId: user.id,
      stage: 'persist',
      detail: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      {
        error: 'Assessment was saved but storing generated tasks failed.',
        code: 'CHECKLIST_PERSIST_FAILED',
        detail: e instanceof Error ? e.message : String(e),
        assessment_submitted: true,
      },
      { status: 500 }
    );
  }

  await supabase
    .from('response_sets')
    .update({
      business_plan_text: null,
      business_plan_file_name: null,
      business_plan_storage_path: null,
      updated_at: now,
    })
    .eq('id', response_set_id)
    .eq('user_id', user.id);

  logEvent('info', 'questionnaire_submit_complete', {
    userId: user.id,
    stage: 'complete',
    success: true,
    score,
    business_stage: stage,
  });

  return NextResponse.json({ score, stage, success: true });
}

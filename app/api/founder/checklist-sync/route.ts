import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';
import { generatePlanWithGemini, persistAiGeneratedPlan, type AiMcq, type ExistingChecklistRow, type ExistingRoadmapRow } from '@/lib/ai-checklist-plan';
import { getMergedFounderContextForAi } from '@/lib/founder-context';

/** Re-run AI checklist/roadmap generation using latest submitted questionnaire + current startup/profile context. */
export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') return NextResponse.json({ error: 'Founders only' }, { status: 403 });

  const { data: latestRs } = await supabase
    .from('response_sets')
    .select('id, questionnaire_id, business_plan_text, ai_followup_questions, ai_followup_answers')
    .eq('user_id', user.id)
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latestRs) {
    return NextResponse.json({ error: 'Submit the questionnaire at least once before syncing AI tasks.' }, { status: 400 });
  }

  const response_set_id = latestRs.id as string;
  const questionnaire_id = latestRs.questionnaire_id as string;

  const { data: stageRow } = await supabase
    .from('business_stage')
    .select('stage, score')
    .eq('user_id', user.id)
    .eq('questionnaire_id', questionnaire_id)
    .maybeSingle();

  if (!stageRow) {
    return NextResponse.json({ error: 'No stage found for your latest submission.' }, { status: 400 });
  }

  const stage = stageRow.stage as string;
  const score = stageRow.score as number;

  const followupQuestions = Array.isArray((latestRs as { ai_followup_questions?: unknown }).ai_followup_questions)
    ? (((latestRs as { ai_followup_questions?: AiMcq[] }).ai_followup_questions ?? []) as AiMcq[]).filter(
        (q) => typeof q?.id === 'string' && typeof q?.question === 'string' && Array.isArray(q?.options)
      )
    : [];

  const followupAnswers =
    ((latestRs as { ai_followup_answers?: Record<string, string | string[]> }).ai_followup_answers as Record<
      string,
      string | string[]
    >) ?? {};

  const { data: histRows } = await supabase
    .from('response_set_context_history')
    .select('business_plan_text, business_plan_file_name, notes, created_at')
    .eq('user_id', user.id)
    .eq('response_set_id', response_set_id)
    .order('created_at', { ascending: false })
    .limit(1);

  const latest = (histRows ?? [])[0] as
    | { business_plan_text?: string | null; business_plan_file_name?: string | null; notes?: string | null; created_at?: string }
    | undefined;
  const snapshotArchive = latest
    ? [
        latest.business_plan_text?.trim() ? `text:${latest.business_plan_text.trim().slice(0, 5000)}` : null,
        latest.notes?.trim() ? `notes:${latest.notes.trim().slice(0, 2000)}` : null,
        latest.business_plan_file_name ? `file:${latest.business_plan_file_name}` : null,
        latest.created_at ? `at:${latest.created_at}` : null,
      ]
        .filter(Boolean)
        .join(' | ')
    : '';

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

  const aiPlan = await generatePlanWithGemini({
    stage,
    score,
    businessPlanText: (latestRs as { business_plan_text?: string | null }).business_plan_text ?? '',
    startupProfileText: founderCtx.startupProfileText,
    profileHints: founderCtx.profileHints,
    followupQuestions,
    followupAnswers,
    snapshotArchive,
    existingChecklist,
    existingRoadmap,
  });

  await persistAiGeneratedPlan(supabase, {
    userId: user.id,
    responseSetId: response_set_id,
    questionnaireId: questionnaire_id,
    finalPlan: aiPlan,
    existingChecklistRows: (existingChecklistRows ?? []) as ExistingChecklistRow[],
    existingRoadmapRows: (existingRoadmapRows ?? []) as ExistingRoadmapRow[],
  });

  return NextResponse.json({ success: true, message: 'Checklist and roadmap updated from your latest context.' });
}

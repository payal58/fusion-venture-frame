import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { enforceAiRateLimit, jsonAiFailure, jsonAiSuccess } from '@/lib/api-ai-route';
import { logEvent } from '@/lib/logger';
import { enqueueAiJob } from '@/lib/ai-jobs';
import {
  generateAdaptiveQuestionnaireJson,
  normalizeMcqList,
  type AdaptiveMcq,
} from '@/lib/adaptive-assessment';

export const maxDuration = 60;

async function loadSnapshotArchive(
  supabase: ReturnType<typeof createServerSupabaseClient>,
  userId: string,
  responseSetId: string
): Promise<string> {
  const { data: histRows } = await supabase
    .from('response_set_context_history')
    .select('business_plan_text, business_plan_file_name, notes, created_at')
    .eq('user_id', userId)
    .eq('response_set_id', responseSetId)
    .order('created_at', { ascending: false })
    .limit(3);

  const lines: string[] = [];
  for (const h of histRows ?? []) {
    const row = h as {
      business_plan_text?: string | null;
      business_plan_file_name?: string | null;
      notes?: string | null;
      created_at?: string;
    };
    const t = row.business_plan_text?.trim();
    const n = row.notes?.trim();
    const parts = [t && `text:${t.slice(0, 4000)}`, n && `notes:${n.slice(0, 2000)}`, row.business_plan_file_name && `file:${row.business_plan_file_name}`]
      .filter(Boolean)
      .join(' | ');
    if (parts) lines.push(`[${row.created_at ?? ''}] ${parts}`);
  }
  return lines.join('\n');
}

export async function POST(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json()) as {
    response_set_id?: string;
    action?: 'generate' | 'save_answers';
    answers?: Record<string, string | string[]>;
  };
  const responseSetId = body.response_set_id?.trim();
  if (!responseSetId) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const { data: rs } = await supabase
    .from('response_sets')
    .select('id, questionnaire_id, business_plan_text')
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!rs) {
    return NextResponse.json({ error: 'Response set not found' }, { status: 404 });
  }

  if (body.action === 'save_answers') {
    const answers = body.answers ?? {};
    const { error } = await supabase
      .from('response_sets')
      .update({ ai_followup_answers: answers, updated_at: new Date().toISOString() })
      .eq('id', responseSetId)
      .eq('user_id', user.id);
    if (error) return NextResponse.json({ error: error.message, code: 'SAVE_ANSWERS_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const rl = await enforceAiRateLimit(supabase, 'followups', user.id);
  if (rl) return rl;

  const wantsAsync =
    request.headers.get('x-vf-async') === '1' || new URL(request.url).searchParams.get('async') === '1';
  if (wantsAsync) {
    // De-dupe: prevent multiple queued jobs from racing and later wiping state.
    // If the user clicks generate multiple times, keep only the newest queued followups job.
    await supabase
      .from('ai_jobs')
      .delete()
      .eq('user_id', user.id)
      .eq('job_type', 'followups_generate')
      .eq('status', 'queued')
      .contains('payload', { response_set_id: responseSetId });

    const { job, error } = await enqueueAiJob(supabase, user.id, 'followups_generate', {
      response_set_id: responseSetId,
    });
    if (error) return NextResponse.json({ error, code: 'ENQUEUE_FAILED' }, { status: 500 });

    // Dev convenience: auto-run a worker tick so local dev doesn't require a cron/runner.
    if (process.env.NODE_ENV !== 'production' && process.env.AI_JOBS_AUTO_RUN_IN_DEV === '1') {
      const { runAiJobsOnce } = await import('@/lib/ai-job-runner');
      void runAiJobsOnce(3).catch(() => null);
    }

    return NextResponse.json({ queued: true, job });
  }

  const snapshotArchive = await loadSnapshotArchive(supabase, user.id, responseSetId);
  const draftContext = (rs.business_plan_text ?? '').trim();
  const businessContext = [draftContext, snapshotArchive].filter(Boolean).join('\n\n---\n\n').trim();

  if (!businessContext) {
    return NextResponse.json(
      {
        error: 'Add a few sentences about your idea in the text box (your draft saves automatically), then generate questions.',
        code: 'MISSING_CONTEXT',
      },
      { status: 400 }
    );
  }

  logEvent('info', 'followups_generate_start', { userId: user.id, stage: 'generate', response_set_id: responseSetId });

  let generated: { questions?: AdaptiveMcq[] };
  try {
    generated = await generateAdaptiveQuestionnaireJson({
      businessContext: draftContext || businessContext.slice(0, 12000),
      snapshotArchive: snapshotArchive || '(no snapshot rows yet)',
    });
  } catch (err) {
    return jsonAiFailure('followups_generate_failed', user.id, 'generate', err, 502);
  }

  const normalized = normalizeMcqList({ questions: generated.questions }, 8);
  const deduped = normalized
    .filter((q, idx, arr) => arr.findIndex((x) => x.question.toLowerCase() === q.question.toLowerCase()) === idx)
    .slice(0, 6);

  if (deduped.length < 4) {
    logEvent('warn', 'followups_insufficient_questions', {
      userId: user.id,
      stage: 'validate',
      got: deduped.length,
    });
    return NextResponse.json(
      {
        error: 'AI returned too few questions. Please try again.',
        code: 'INSUFFICIENT_QUESTIONS',
      },
      { status: 500 }
    );
  }

  const { error: upErr } = await supabase
    .from('response_sets')
    .update({
      ai_followup_questions: deduped,
      ai_followup_answers: {},
      updated_at: new Date().toISOString(),
    })
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .eq('status', 'draft');

  if (upErr) {
    logEvent('error', 'followups_persist_failed', { userId: user.id, stage: 'persist', detail: upErr.message });
    return NextResponse.json({ error: upErr.message, code: 'PERSIST_FAILED' }, { status: 500 });
  }

  jsonAiSuccess('followups_generate_ok', user.id, 'done', { count: deduped.length });

  return NextResponse.json({
    source: 'gemini',
    model: process.env.GEMINI_MODEL ?? null,
    response_set_id: responseSetId,
    questions: deduped,
  });
}

import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export const maxDuration = 60;
import {
  generateAdaptiveQuestionnaireJson,
  normalizeMcqList,
  type AdaptiveMcq,
} from '@/lib/adaptive-assessment';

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
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const snapshotArchive = await loadSnapshotArchive(supabase, user.id, responseSetId);
  const draftContext = (rs.business_plan_text ?? '').trim();
  const businessContext = [draftContext, snapshotArchive].filter(Boolean).join('\n\n---\n\n').trim();

  if (!businessContext) {
    return NextResponse.json(
      { error: 'Add a few sentences about your idea in the text box (your draft saves automatically), then generate questions.' },
      { status: 400 }
    );
  }

  let generated: { questions?: AdaptiveMcq[] };
  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY missing on server');
    }
    generated = await generateAdaptiveQuestionnaireJson({
      businessContext: draftContext || businessContext.slice(0, 12000),
      snapshotArchive: snapshotArchive || '(no snapshot rows yet)',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Could not generate questions. Try again in a moment.',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }

  const normalized = normalizeMcqList({ questions: generated.questions }, 8);
  const deduped = normalized
    .filter((q, idx, arr) => arr.findIndex((x) => x.question.toLowerCase() === q.question.toLowerCase()) === idx)
    .slice(0, 6);

  if (deduped.length < 4) {
    return NextResponse.json({ error: 'AI returned too few questions. Please try again.' }, { status: 500 });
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
    return NextResponse.json({ error: upErr.message }, { status: 500 });
  }

  return NextResponse.json({
    source: 'gemini',
    model: process.env.GEMINI_MODEL ?? null,
    response_set_id: responseSetId,
    questions: deduped,
  });
}

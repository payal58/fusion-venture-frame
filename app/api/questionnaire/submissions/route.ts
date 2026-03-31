import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { calculateTotalScore, getStageFromScore } from '@/lib/stage-engine';

export async function GET(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const questionnaireId = searchParams.get('questionnaire_id')?.trim() || null;

  let q = supabase
    .from('response_sets')
    .select('id, questionnaire_id, status, submitted_at, created_at, ai_followup_questions, ai_followup_answers')
    .eq('user_id', user.id)
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: false })
    .limit(20);

  if (questionnaireId) q = q.eq('questionnaire_id', questionnaireId);

  const { data: sets, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const responseSets = (sets ?? []) as {
    id: string;
    questionnaire_id: string;
    submitted_at: string | null;
    created_at: string;
    ai_followup_questions: unknown;
    ai_followup_answers: unknown;
  }[];

  const rsIds = responseSets.map((s) => s.id);
  const { data: respRows, error: rErr } = await supabase
    .from('responses')
    .select('response_set_id, question_id, value')
    .in('response_set_id', rsIds);
  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

  const allQuestionIds = [...new Set((respRows ?? []).map((r) => (r as { question_id: string }).question_id))];
  const { data: qRows } = await supabase.from('questions').select('id, question_text, order_index, max_score').in('id', allQuestionIds);
  const qById = Object.fromEntries(
    (qRows ?? []).map((q) => [q.id as string, q as { id: string; question_text: string; order_index: number; max_score: number }])
  );

  const responsesBySet = new Map<string, { question_id: string; value: unknown }[]>();
  for (const r of respRows ?? []) {
    const row = r as { response_set_id: string; question_id: string; value: unknown };
    const list = responsesBySet.get(row.response_set_id) ?? [];
    list.push({ question_id: row.question_id, value: row.value });
    responsesBySet.set(row.response_set_id, list);
  }

  const payload = responseSets.map((rs) => {
    const list = responsesBySet.get(rs.id) ?? [];
    const ordered = [...list]
      .map((r) => ({ ...r, order_index: qById[r.question_id]?.order_index ?? 9999, question_text: qById[r.question_id]?.question_text ?? '' }))
      .sort((a, b) => a.order_index - b.order_index);

    const answersForScore = ordered.map((r) => ({ value: r.value, max_score: qById[r.question_id]?.max_score ?? 5 }));
    const score = Math.min(100, calculateTotalScore(answersForScore));
    const stage = getStageFromScore(score);

    return {
      id: rs.id,
      questionnaire_id: rs.questionnaire_id,
      submitted_at: rs.submitted_at ?? rs.created_at,
      score,
      stage,
      intake: ordered.slice(0, 5).map((r) => ({
        question_id: r.question_id,
        question_text: r.question_text,
        value: r.value,
      })),
      followups: Array.isArray(rs.ai_followup_questions) ? rs.ai_followup_questions : [],
      followup_answers: rs.ai_followup_answers && typeof rs.ai_followup_answers === 'object' ? rs.ai_followup_answers : {},
    };
  });

  return NextResponse.json(payload);
}


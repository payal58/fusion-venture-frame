import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { generateJsonWithGemini } from '@/lib/gemini';
import { calculateTotalScore, getStageFromScore } from '@/lib/stage-engine';

type FollowupMcq = {
  id: string;
  question: string;
  options: { id: string; label: string }[];
};
type GeneratedFollowups = { questions: FollowupMcq[] };

function buildPrompt(params: {
  stage: string;
  intake: { question: string; answer: unknown }[];
  businessPlanText: string;
  snapshotArchive: string;
  responseSetId: string;
}) {
  const intakeBlock = params.intake
    .map((i, idx) => `${idx + 1}. ${i.question}\nAnswer: ${JSON.stringify(i.answer)}`)
    .join('\n\n');
  return `
You are an experienced startup advisor.
Generate exactly 5 follow-up questions as SIMPLE MULTIPLE-CHOICE questions (MCQ) tailored to THIS founder only. Use the intake answers, current draft business context, AND the saved snapshot archive so questions feel personal and specific.

Goals:
- Keep questions short and easy (founder should answer in 5–10 seconds)
- Options should be mutually exclusive, simple phrases (no paragraphs)
- Tie at least 3 questions to specific details from the business plan or snapshot archive when present
- Cover: customer segment, problem urgency, monetization, traction, go-to-market, and current bottleneck
- Each question must have 4 options

Stage context (from intake score):
${params.stage}

Return STRICT JSON only (no markdown), with this exact shape:
{
  "questions":[
    {"id":"q1","question":"...","options":[{"id":"a","label":"..."},{"id":"b","label":"..."},{"id":"c","label":"..."},{"id":"d","label":"..."}]}
  ]
}

response_set_id:
${params.responseSetId}

Intake responses (Q1–Q5):
${intakeBlock}

Current draft business plan / context on the response set:
${params.businessPlanText || '(none)'}

Saved snapshot archive (newest first; may include file names and notes):
${params.snapshotArchive || '(no snapshots yet)'}

If the archive is empty, still personalize using intake + draft context only.
`;
}

function fallbackFollowups(stage: string, intake: { question: string; answer: unknown }[], businessPlanText: string): string[] {
  const summary = `${JSON.stringify(intake)} ${businessPlanText}`.toLowerCase();
  const hasRevenue = /(revenue|sales|paying)/.test(summary);
  const hasB2B = /(b2b|enterprise|saas)/.test(summary);
  const hasB2C = /(b2c|consumer|d2c|ecommerce)/.test(summary);
  return [
    'Who exactly is your primary customer segment, and what painful problem are you solving for them?',
    hasRevenue
      ? 'What are your current monthly revenue drivers, and which one can realistically double in the next 90 days?'
      : 'What is your fastest path to your first 10 paying customers, and how will you validate willingness to pay?',
    hasB2B
      ? 'What is your B2B sales cycle today, and which stage creates the biggest delay or drop-off?'
      : hasB2C
        ? 'Which acquisition channels are most promising for your consumer audience, and what CAC target are you aiming for?'
        : 'Which customer acquisition channel will you prioritize first, and why?',
    'What are the top 3 execution risks in the next 6 months (team, product, market, cash), and how will you mitigate each?',
    `Based on your current stage (${stage}), what are the top 3 milestones for the next 30/60/90 days, and what measurable evidence will prove each milestone is working?`,
  ];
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

  const { data: baseQuestions, error: qErr } = await supabase
    .from('questions')
    .select('id, order_index, question_text, max_score')
    .eq('questionnaire_id', rs.questionnaire_id)
    .order('order_index', { ascending: true })
    .limit(5);
  if (qErr) return NextResponse.json({ error: qErr.message }, { status: 500 });
  if (!baseQuestions || baseQuestions.length < 5) {
    return NextResponse.json({ error: 'Need at least 5 predefined questions configured.' }, { status: 400 });
  }

  const intakeIds = baseQuestions.map((q) => q.id);
  const { data: baseResponses, error: rErr } = await supabase
    .from('responses')
    .select('question_id, value')
    .eq('response_set_id', responseSetId)
    .in('question_id', intakeIds);
  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });
  if ((baseResponses ?? []).length < 5) {
    return NextResponse.json({ error: 'Please answer the first 5 intake questions before generating follow-ups.' }, { status: 400 });
  }

  const answerById = Object.fromEntries((baseResponses ?? []).map((r) => [r.question_id, r.value]));
  const maxScoreByQuestion = Object.fromEntries((baseQuestions ?? []).map((q) => [q.id, q.max_score ?? 5]));

  const answersForScore = (baseResponses ?? []).map((r: { question_id: string; value: unknown }) => ({
    value: r.value,
    max_score: maxScoreByQuestion[r.question_id] ?? 5,
  }));
  const score = Math.min(100, calculateTotalScore(answersForScore));
  const stage = getStageFromScore(score);

  const intake = baseQuestions.map((q) => ({
    question: q.question_text,
    answer: answerById[q.id] ?? null,
  }));

  const { data: histRows } = await supabase
    .from('response_set_context_history')
    .select('business_plan_text, business_plan_file_name, notes, created_at')
    .eq('user_id', user.id)
    .eq('response_set_id', responseSetId)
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

  const prompt = buildPrompt({
    stage,
    intake,
    businessPlanText: rs.business_plan_text ?? '',
    snapshotArchive,
    responseSetId,
  });

  let generated: GeneratedFollowups;
  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY missing on server');
    }
    generated = await generateJsonWithGemini<GeneratedFollowups>(prompt);
  } catch (err) {
    // Do NOT silently fall back to generic questions — that makes the product look “static”.
    return NextResponse.json(
      {
        error: 'Gemini follow-up generation failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }

  const normalized = (generated.questions ?? [])
    .map((q, i) => {
      const id = (q.id || `q${i + 1}`).toString().trim() || `q${i + 1}`;
      const question = (q.question || '').toString().trim();
      const options = Array.isArray(q.options) ? q.options : [];
      const cleanOptions = options
        .map((o, j) => ({
          id: (o?.id || String.fromCharCode(97 + j)).toString().trim() || String.fromCharCode(97 + j),
          label: (o?.label || '').toString().trim(),
        }))
        .filter((o) => o.label.length > 0)
        .slice(0, 4);
      if (!question || cleanOptions.length < 2) return null;
      // Ensure exactly 4 options for UI consistency.
      while (cleanOptions.length < 4) cleanOptions.push({ id: `x${cleanOptions.length + 1}`, label: 'Other' });
      return { id, question, options: cleanOptions.slice(0, 4) } as FollowupMcq;
    })
    .filter(Boolean) as FollowupMcq[];

  const deduped = normalized
    .filter((q, idx, arr) => arr.findIndex((x) => x.question.toLowerCase() === q.question.toLowerCase()) === idx)
    .slice(0, 5);

  if (deduped.length === 0) {
    return NextResponse.json({ error: 'AI returned empty follow-up questions.' }, { status: 500 });
  }

  // IMPORTANT: Do NOT persist generated questions to Supabase.
  // This keeps followups truly AI-curated per run and avoids “static-from-DB” behavior.
  return NextResponse.json({
    source: 'gemini',
    model: process.env.GEMINI_MODEL ?? null,
    response_set_id: responseSetId,
    questions: deduped,
  });
}

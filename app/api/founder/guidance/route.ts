import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { generateTextWithGemini } from '@/lib/gemini';

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: 'Guidance is temporarily unavailable.', guidance: null },
      { status: 503 }
    );
  }

  const [{ data: stageRow }, { data: histRows }, { data: taskRows }] = await Promise.all([
    supabase
      .from('business_stage')
      .select('stage, inferred_industry, stage_rationale')
      .eq('user_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('response_set_context_history')
      .select('business_plan_text, notes, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(2),
    supabase
      .from('user_checklist_tasks')
      .select('title, personalized_title, status')
      .eq('user_id', user.id)
      .is('template_id', null)
      .order('created_at', { ascending: true })
      .limit(12),
  ]);

  const stage = stageRow?.stage ? String(stageRow.stage).replace(/_/g, ' ') : 'not yet assessed';
  const industry = stageRow?.inferred_industry ? String(stageRow.inferred_industry) : '';

  const notebookBits = (histRows ?? [])
    .map((h) => {
      const r = h as { business_plan_text?: string | null; notes?: string | null };
      const t = r.business_plan_text?.trim();
      const n = r.notes?.trim();
      return [t && t.slice(0, 1200), n && n.slice(0, 400)].filter(Boolean).join(' — ');
    })
    .filter(Boolean)
    .slice(0, 2)
    .join('\n');

  const openTasks = (taskRows ?? [])
    .filter((t) => (t as { status?: string }).status !== 'approved')
    .map((t) => {
      const row = t as { personalized_title?: string | null; title?: string | null };
      return (row.personalized_title ?? row.title ?? '').trim();
    })
    .filter(Boolean)
    .slice(0, 8);

  const taskLine = openTasks.length > 0 ? openTasks.join('; ') : 'No open tasks listed yet.';

  const prompt = `You are a supportive startup advisor for VentureFrame. Write short, practical guidance for ONE founder.

Context (do not repeat as a score or numeric readiness label):
- Current phase (from our app): ${stage}${industry ? `\n- Industry hint: ${industry}` : ''}
- Their recent notes / notebook context (may be empty):
${notebookBits || '(none yet)'}

- Open tasks they are working on:
${taskLine}

Rules:
- Write 2–4 sentences in plain English.
- Be specific and actionable (one or two concrete next steps), not generic cheerleading.
- Do NOT give a numeric score, percentage, or "readiness" framing.
- Do NOT say "your readiness score" or similar.
- Warm, direct tone.

Guidance:`;

  try {
    const guidance = await generateTextWithGemini(prompt);
    const trimmed = guidance.trim();
    if (!trimmed) {
      return NextResponse.json({ error: 'Empty guidance.', guidance: null }, { status: 500 });
    }
    return NextResponse.json({ guidance: trimmed, source: 'gemini' });
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Could not load guidance right now.',
        detail: err instanceof Error ? err.message : String(err),
        guidance: null,
      },
      { status: 502 }
    );
  }
}

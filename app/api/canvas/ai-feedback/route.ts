import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { generateTextWithGemini } from '@/lib/gemini';
import { BMC_BLOCKS } from '@/lib/bmc';

async function loadBusinessSnapshotContext(
  supabase: ReturnType<typeof createServerSupabaseClient>,
  userId: string
): Promise<string> {
  const parts: string[] = [];

  const { data: rs } = await supabase
    .from('response_sets')
    .select('id, business_plan_text, business_plan_file_name, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (rs?.business_plan_text?.trim()) {
    parts.push(`Current draft business context (response set):\n${rs.business_plan_text.trim()}`);
  }

  if (rs?.id) {
    const { data: history } = await supabase
      .from('response_set_context_history')
      .select('business_plan_text, business_plan_file_name, notes, created_at')
      .eq('response_set_id', rs.id)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5);

    if (history?.length) {
      parts.push('\n--- Saved snapshots (newest first) ---');
      for (const h of history) {
        const t = h.business_plan_text?.trim() ?? '';
        const n = (h as { notes?: string | null }).notes?.trim() ?? '';
        const line = [t && `Text: ${t}`, n && `Notes: ${n}`, h.business_plan_file_name && `File: ${h.business_plan_file_name}`]
          .filter(Boolean)
          .join('\n');
        if (line) parts.push(`\n[${new Date(h.created_at).toISOString()}]\n${line}`);
      }
    }
  }

  return parts.join('\n').trim() || 'No saved business snapshots yet. Feedback will rely on the canvas text only.';
}

export async function POST(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { blocks?: Record<string, string> };

  const { data: row } = await supabase
    .from('business_model_canvases')
    .select('id, blocks')
    .eq('user_id', user.id)
    .maybeSingle();

  const blocks =
    body.blocks && typeof body.blocks === 'object'
      ? body.blocks
      : ((row?.blocks as Record<string, string>) ?? {});

  const snapshotContext = await loadBusinessSnapshotContext(supabase, user.id);

  const canvasLines = BMC_BLOCKS.map((b) => {
    const text = (blocks[b.key] ?? '').trim() || '(empty)';
    return `### ${b.label}\n${text}`;
  }).join('\n\n');

  const prompt = `You are an experienced startup mentor and venture analyst for VentureFrame / Fusion.

The founder filled a Business Model Canvas. You also have their saved business context snapshots from the platform (questionnaire intake, business plan notes, etc.).

## Saved business context (from platform)
${snapshotContext}

## Business Model Canvas (founder input)
${canvasLines}

## Instructions
Write structured feedback in Markdown:
- Start with a short executive summary (2–4 sentences).
- Use ## headings: Strengths, Gaps & risks, Suggested experiments (next 2 weeks), Canvas coherence
- Under "Suggested experiments", use a numbered list of 3–5 concrete, testable actions.
- Reference specific canvas sections when relevant.
- If many sections are empty, say so and prioritize what to fill first.
- Keep total length under 900 words. Be direct and practical, not generic.`;

  let feedback: string;
  try {
    feedback = await generateTextWithGemini(prompt);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'AI unavailable';
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const now = new Date().toISOString();

  if (row?.id) {
    const { error } = await supabase
      .from('business_model_canvases')
      .update({ ai_feedback: feedback, ai_feedback_at: now, updated_at: now })
      .eq('id', row.id)
      .eq('user_id', user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await supabase.from('business_model_canvases').insert({
      user_id: user.id,
      blocks: body.blocks ?? {},
      ai_feedback: feedback,
      ai_feedback_at: now,
      updated_at: now,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ feedback, ai_feedback_at: now });
}

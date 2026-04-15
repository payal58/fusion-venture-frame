import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { enforceAiRateLimit, jsonAiFailure, jsonAiSuccess } from '@/lib/api-ai-route';
import { logEvent } from '@/lib/logger';
import { generateTextWithGemini } from '@/lib/gemini';
import { BMC_BLOCKS } from '@/lib/bmc';

export const maxDuration = 60;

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

async function loadLatestAssessmentQa(
  supabase: ReturnType<typeof createServerSupabaseClient>,
  userId: string
): Promise<string> {
  const { data: rs } = await supabase
    .from('response_sets')
    .select('ai_followup_questions, ai_followup_answers, status, submitted_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!rs) return '(No assessment data yet.)';

  const questions = Array.isArray(rs.ai_followup_questions) ? rs.ai_followup_questions : [];
  const answers =
    rs.ai_followup_answers && typeof rs.ai_followup_answers === 'object'
      ? (rs.ai_followup_answers as Record<string, string>)
      : {};

  if (questions.length === 0) return '(Assessment questions not generated or cleared.)';

  const lines: string[] = [];
  for (const q of questions as { id?: string; question?: string; options?: { id: string; label: string }[] }[]) {
    const id = q.id ?? '';
    const picked = answers[id] ?? '';
    const label =
      q.options?.find((o) => o.id === picked)?.label ?? (picked ? `option id: ${picked}` : '(no answer)');
    lines.push(`Q: ${q.question ?? ''}\nA: ${label}`);
  }
  return [`Status: ${(rs as { status?: string }).status ?? 'unknown'}`, ...lines].join('\n\n');
}

type FeedbackSnapshot = { at: string; feedback: string; blocks: Record<string, string> };

export async function POST(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await enforceAiRateLimit(supabase, 'canvas_feedback', user.id);
  if (rl) return rl;

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { blocks?: Record<string, string> };

  const { data: row } = await supabase
    .from('business_model_canvases')
    .select('id, blocks, feedback_snapshots')
    .eq('user_id', user.id)
    .maybeSingle();

  const blocks =
    body.blocks && typeof body.blocks === 'object'
      ? body.blocks
      : ((row?.blocks as Record<string, string>) ?? {});

  const snapshotContext = await loadBusinessSnapshotContext(supabase, user.id);
  const assessmentQa = await loadLatestAssessmentQa(supabase, user.id);

  const canvasLines = BMC_BLOCKS.map((b) => {
    const text = (blocks[b.key] ?? '').trim() || '(empty)';
    return `### ${b.label}\n${text}`;
  }).join('\n\n');

  const prompt = `You are a supportive startup coach helping someone practice filling out a Business Model Canvas.

This canvas describes the SAME venture / idea the platform already built a simple assessment for. Use the assessment answers to stay consistent when you comment on the canvas.

## Saved business context (from "My Notebook" / questionnaire)
${snapshotContext}

## Latest adaptive assessment (plain-language Q&A — same idea)
${assessmentQa}

## Current Business Model Canvas (founder input)
${canvasLines}

## Instructions
Give feedback as if they are learning by doing. Use clear language (not corporate jargon).

Write structured feedback in Markdown with these sections:
- **Summary** — 2–4 sentences.
- **Strengths** — bullet list; point to specific canvas sections.
- **Limitations & gaps** — what is missing, unclear, or risky; be direct but kind.
- **Drawbacks or tensions** — trade-offs they should watch (e.g. cost vs reach).
- **Practice tips** — 3–5 numbered ideas to improve the weakest areas in the next week.

Keep under 1000 words. Reference both the assessment and the canvas when useful. If many blocks are empty, say so and suggest what to fill first.`;

  logEvent('info', 'canvas_ai_feedback_start', { userId: user.id, stage: 'gemini' });

  let feedback: string;
  try {
    feedback = await generateTextWithGemini(prompt);
  } catch (e) {
    return jsonAiFailure('canvas_ai_feedback_failed', user.id, 'gemini', e, 502);
  }

  const now = new Date().toISOString();

  const snapshotEntry: FeedbackSnapshot = {
    at: now,
    feedback,
    blocks: { ...blocks },
  };

  const prevSnaps = Array.isArray((row as { feedback_snapshots?: unknown })?.feedback_snapshots)
    ? ((row as { feedback_snapshots: FeedbackSnapshot[] }).feedback_snapshots ?? [])
    : [];
  const merged = [snapshotEntry, ...prevSnaps].slice(0, 25);

  if (row?.id) {
    const { error } = await supabase
      .from('business_model_canvases')
      .update({
        ai_feedback: feedback,
        ai_feedback_at: now,
        feedback_snapshots: merged,
        updated_at: now,
      })
      .eq('id', row.id)
      .eq('user_id', user.id);
    if (error) {
      logEvent('error', 'canvas_ai_feedback_persist_failed', { userId: user.id, detail: error.message });
      return NextResponse.json({ error: error.message, code: 'PERSIST_FAILED' }, { status: 500 });
    }
  } else {
    const { error } = await supabase.from('business_model_canvases').insert({
      user_id: user.id,
      blocks: body.blocks ?? {},
      ai_feedback: feedback,
      ai_feedback_at: now,
      feedback_snapshots: merged,
      updated_at: now,
    });
    if (error) {
      logEvent('error', 'canvas_ai_feedback_insert_failed', { userId: user.id, detail: error.message });
      return NextResponse.json({ error: error.message, code: 'PERSIST_FAILED' }, { status: 500 });
    }
  }

  jsonAiSuccess('canvas_ai_feedback_ok', user.id, 'done', { feedback_chars: feedback.length });

  return NextResponse.json({ feedback, ai_feedback_at: now, feedback_snapshots: merged });
}

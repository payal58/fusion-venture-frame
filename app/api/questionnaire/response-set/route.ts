import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { deleteNotStartedAiChecklistTasks } from '@/lib/ai-checklist-plan';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const questionnaireId = searchParams.get('questionnaire_id');
  if (!questionnaireId) {
    return NextResponse.json({ error: 'questionnaire_id required' }, { status: 400 });
  }

  // Prefer an active draft; otherwise fall back to most recent submitted set.
  const { data, error } = await supabase
    .from('response_sets')
    .select('*')
    .eq('user_id', user.id)
    .eq('questionnaire_id', questionnaireId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const list = Array.isArray(data) ? data : [];
  const draft = list.find((r) => (r as { status?: string }).status === 'draft') ?? null;
  const submitted = list.find((r) => (r as { status?: string }).status === 'submitted') ?? null;
  return NextResponse.json(draft ?? submitted);
}

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { questionnaire_id, reset } = body as { questionnaire_id?: string; reset?: boolean };
  if (!questionnaire_id) {
    return NextResponse.json({ error: 'questionnaire_id required' }, { status: 400 });
  }

  const now = new Date().toISOString();
  if (reset) {
    try {
      await deleteNotStartedAiChecklistTasks(supabase, user.id);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : 'Could not clear previous tasks.' },
        { status: 500 }
      );
    }

    // Start a new draft (do not overwrite existing submitted sets).
    const { data: draftRows } = await supabase
      .from('response_sets')
      .select('id')
      .eq('user_id', user.id)
      .eq('questionnaire_id', questionnaire_id)
      .eq('status', 'draft')
      .limit(1);
    const existingDraftId = Array.isArray(draftRows) ? (draftRows[0]?.id as string | undefined) : undefined;
    if (existingDraftId) {
      // Clear draft responses so the user can retake cleanly.
      await supabase.from('responses').delete().eq('response_set_id', existingDraftId);
      await supabase
        .from('response_sets')
        .update({
          business_plan_text: null,
          business_plan_file_name: null,
          business_plan_storage_path: null,
          ai_followup_questions: [],
          ai_followup_answers: {},
          updated_at: now,
        })
        .eq('id', existingDraftId)
        .eq('user_id', user.id);
      const { data: cleared } = await supabase
        .from('response_sets')
        .select('*')
        .eq('id', existingDraftId)
        .eq('user_id', user.id)
        .maybeSingle();
      return NextResponse.json(cleared);
    }
    const { data: created, error: createErr } = await supabase
      .from('response_sets')
      .insert({
        user_id: user.id,
        questionnaire_id,
        status: 'draft',
        updated_at: now,
      })
      .select('*')
      .single();
    if (createErr) return NextResponse.json({ error: createErr.message }, { status: 500 });
    return NextResponse.json(created);
  }

  // Get existing draft (single draft enforced by partial unique index); else create new.
  const { data: existingDrafts } = await supabase
    .from('response_sets')
    .select('*')
    .eq('user_id', user.id)
    .eq('questionnaire_id', questionnaire_id)
    .eq('status', 'draft')
    .order('created_at', { ascending: false })
    .limit(1);
  const existingDraft = Array.isArray(existingDrafts) ? existingDrafts[0] : null;
  if (existingDraft) return NextResponse.json(existingDraft);

  const { data, error } = await supabase
    .from('response_sets')
    .insert({
      user_id: user.id,
      questionnaire_id,
      status: 'draft',
      updated_at: now,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

/** Auto-save draft idea text (no snapshot row) — used while typing in assessment. */
export async function PATCH(request: Request) {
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
    business_plan_text?: string;
  };
  const responseSetId = body.response_set_id?.trim();
  if (!responseSetId) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const text = typeof body.business_plan_text === 'string' ? body.business_plan_text : '';
  if (text.length > 120000) {
    return NextResponse.json({ error: 'Text is too long' }, { status: 400 });
  }

  const { data: row, error: findErr } = await supabase
    .from('response_sets')
    .select('id, status')
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (findErr) return NextResponse.json({ error: findErr.message }, { status: 500 });
  if (!row || (row as { status?: string }).status !== 'draft') {
    return NextResponse.json({ error: 'Only draft assessments can be auto-saved' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('response_sets')
    .update({ business_plan_text: text || null, updated_at: now })
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .eq('status', 'draft')
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(updated);
}

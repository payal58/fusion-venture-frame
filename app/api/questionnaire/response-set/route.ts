import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';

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

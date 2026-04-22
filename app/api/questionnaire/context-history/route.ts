import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope');

  if (scope === 'all') {
    const { data, error } = await supabase
      .from('response_set_context_history')
      .select('id, response_set_id, business_plan_text, business_plan_file_name, notes, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) {
      const msg = error.message ?? '';
      if (msg.toLowerCase().includes('notes') && msg.toLowerCase().includes('column')) {
        const { data: rows, error: err2 } = await supabase
          .from('response_set_context_history')
          .select('id, response_set_id, business_plan_text, business_plan_file_name, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (err2) return NextResponse.json({ error: err2.message }, { status: 500 });
        return NextResponse.json((rows ?? []).map((row) => ({ ...row, notes: null as string | null })));
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(data ?? []);
  }

  const responseSetId = searchParams.get('response_set_id');
  if (!responseSetId) return NextResponse.json({ error: 'response_set_id or scope=all required' }, { status: 400 });

  const { data, error } = await supabase
    .from('response_set_context_history')
    .select('id, response_set_id, business_plan_text, business_plan_file_name, notes, created_at')
    .eq('response_set_id', responseSetId)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) {
    const msg = error.message ?? '';
    if (msg.toLowerCase().includes('notes') && msg.toLowerCase().includes('column')) {
      const { data: rows, error: err2 } = await supabase
        .from('response_set_context_history')
        .select('id, response_set_id, business_plan_text, business_plan_file_name, created_at')
        .eq('response_set_id', responseSetId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (err2) return NextResponse.json({ error: err2.message }, { status: 500 });
      return NextResponse.json((rows ?? []).map((row) => ({ ...row, notes: null as string | null })));
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data ?? []);
}

/** Insert a new snapshot row (version) without removing prior versions. */
export async function POST(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json()) as {
    response_set_id?: string;
    business_plan_text?: string | null;
    notes?: string | null;
    business_plan_file_name?: string | null;
  };

  const responseSetId = body.response_set_id?.trim();
  if (!responseSetId) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const { data: rs } = await supabase
    .from('response_sets')
    .select('id')
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!rs) {
    return NextResponse.json({ error: 'Response set not found' }, { status: 404 });
  }

  const insertPayload: Record<string, unknown> = {
    response_set_id: responseSetId,
    user_id: user.id,
    business_plan_text: body.business_plan_text ?? null,
    business_plan_file_name: body.business_plan_file_name ?? null,
  };
  if (body.notes !== undefined) {
    insertPayload.notes = body.notes ?? null;
  }

  const { data: row, error } = await supabase
    .from('response_set_context_history')
    .insert(insertPayload)
    .select('id, response_set_id, business_plan_text, business_plan_file_name, notes, created_at')
    .single();

  if (error) {
    const msg = error.message ?? '';
    const mentionsNotes =
      msg.toLowerCase().includes('notes') && (msg.toLowerCase().includes('column') || msg.toLowerCase().includes('does not exist'));
    if (mentionsNotes) {
      const { data: row2, error: err2 } = await supabase
        .from('response_set_context_history')
        .insert({
          response_set_id: responseSetId,
          user_id: user.id,
          business_plan_text: body.business_plan_text ?? null,
          business_plan_file_name: body.business_plan_file_name ?? null,
        })
        .select('id, response_set_id, business_plan_text, business_plan_file_name, created_at')
        .single();
      if (err2) return NextResponse.json({ error: err2.message }, { status: 500 });
      return NextResponse.json({ ...row2, notes: null as string | null });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(row);
}

export async function PATCH(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json()) as {
    context_history_id?: string;
    business_plan_text?: string | null;
    notes?: string | null;
  };

  if (!body.context_history_id?.trim()) {
    return NextResponse.json({ error: 'context_history_id required' }, { status: 400 });
  }

  const { error } = await supabase
    .from('response_set_context_history')
    .update({
      business_plan_text: body.business_plan_text ?? null,
      // notes column might not exist yet on older DBs; we handle fallback on error.
      notes: body.notes ?? null,
    })
    .eq('id', body.context_history_id)
    .eq('user_id', user.id);

  if (error) {
    const msg = error.message ?? '';
    const mentionsNotes =
      msg.toLowerCase().includes('notes') && (msg.toLowerCase().includes('column') || msg.toLowerCase().includes('does not exist'));
    if (mentionsNotes) {
      const { error: error2 } = await supabase
        .from('response_set_context_history')
        .update({ business_plan_text: body.business_plan_text ?? null })
        .eq('id', body.context_history_id)
        .eq('user_id', user.id);
      if (error2) return NextResponse.json({ error: error2.message }, { status: 500 });
      return NextResponse.json({ ok: true, notes_skipped: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const { data, error } = await supabase
    .from('response_set_context_history')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Snapshot not found or not permitted.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

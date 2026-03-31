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
  const responseSetId = searchParams.get('response_set_id');
  if (!responseSetId) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('responses')
    .select('*')
    .eq('response_set_id', responseSetId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data ?? []);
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
  const { response_set_id, question_id, value, score } = body;
  if (!response_set_id || !question_id || value === undefined) {
    return NextResponse.json({ error: 'response_set_id, question_id, value required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('responses')
    .upsert(
      {
        response_set_id,
        question_id,
        value,
        score: score ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'response_set_id,question_id' }
    )
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function PUT(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { responses } = body; // Array of { response_set_id, question_id, value, score? }
  if (!Array.isArray(responses) || responses.length === 0) {
    return NextResponse.json({ error: 'responses array required' }, { status: 400 });
  }

  const rows = responses.map((r: { response_set_id: string; question_id: string; value: unknown; score?: number }) => ({
    response_set_id: r.response_set_id,
    question_id: r.question_id,
    value: r.value,
    score: r.score ?? null,
    updated_at: new Date().toISOString(),
  }));

  const { data, error } = await supabase.from('responses').upsert(rows, {
    onConflict: 'response_set_id,question_id',
  }).select('*');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

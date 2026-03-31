import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const { data, error } = await supabase.from('founder_startup_profiles').select('*').eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? {});
}

export async function PATCH(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const body = (await request.json()) as {
    startup_name?: string | null;
    industry?: string | null;
    problem_statement?: string | null;
    target_customer?: string | null;
    team_size?: number | null;
    founder_structure?: string | null;
    revenue_status?: string | null;
  };

  const row = {
    user_id: user.id,
    startup_name: body.startup_name ?? null,
    industry: body.industry ?? null,
    problem_statement: body.problem_statement ?? null,
    target_customer: body.target_customer ?? null,
    team_size: body.team_size ?? null,
    founder_structure: body.founder_structure ?? null,
    revenue_status: body.revenue_status ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from('founder_startup_profiles').upsert(row, { onConflict: 'user_id' }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

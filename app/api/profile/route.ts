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

  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json()) as {
    full_name?: string | null;
    faculty?: string | null;
    program?: string | null;
    degree_level?: string | null;
    past_startups_count?: number | null;
    skills?: string[] | null;
  };

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.full_name !== undefined) patch.full_name = body.full_name;
  if (body.faculty !== undefined) patch.faculty = body.faculty;
  if (body.program !== undefined) patch.program = body.program;
  if (body.degree_level !== undefined) patch.degree_level = body.degree_level;
  if (body.past_startups_count !== undefined) patch.past_startups_count = body.past_startups_count;
  if (body.skills !== undefined) patch.skills = body.skills ?? [];

  const { data, error } = await supabase.from('profiles').update(patch).eq('id', user.id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

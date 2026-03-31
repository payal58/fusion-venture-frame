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

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'consultant') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data: assignments } = await supabase
    .from('consultant_assignments')
    .select('founder_id')
    .eq('consultant_id', user.id);

  const founderIds = [...new Set((assignments ?? []).map((a: { founder_id: string }) => a.founder_id))];
  if (founderIds.length === 0) {
    return NextResponse.json([]);
  }

  const { data: founders, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, created_at')
    .in('id', founderIds)
    .eq('role', 'founder');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(founders ?? []);
}

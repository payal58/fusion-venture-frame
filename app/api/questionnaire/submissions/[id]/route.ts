import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const token = getTokenFromRequest(_request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await ctx.params;
  const submissionId = String(id ?? '').trim();
  if (!submissionId) return NextResponse.json({ error: 'id required' }, { status: 400 });

  // Delete the submission response_set. (Tasks remain; snapshots may remain if migration 011 is applied.)
  const { error } = await supabase.from('response_sets').delete().eq('id', submissionId).eq('user_id', user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}


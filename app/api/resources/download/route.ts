import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'founder') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const { data: resource, error } = await supabase
    .from('resources')
    .select('*')
    .eq('id', id)
    .single();
  if (error || !resource) return NextResponse.json({ error: error?.message || 'Not found' }, { status: 404 });

  if (resource.type !== 'file' || !resource.storage_bucket || !resource.storage_path) {
    return NextResponse.json({ error: 'Resource is not a file' }, { status: 400 });
  }

  if (resource.stage) {
    const { data: stageRow } = await supabase
      .from('business_stage')
      .select('stage')
      .eq('user_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!stageRow?.stage || stageRow.stage !== resource.stage) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  const { data: signed, error: signedError } = await supabase.storage
    .from(resource.storage_bucket)
    .createSignedUrl(resource.storage_path, 60 * 30);
  if (signedError || !signed?.signedUrl) {
    return NextResponse.json({ error: signedError?.message || 'Failed to sign URL' }, { status: 500 });
  }

  return NextResponse.json({ url: signed.signedUrl });
}


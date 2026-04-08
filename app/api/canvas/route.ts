import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

function normalizeBlocks(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    out[k] = typeof v === 'string' ? v : v == null ? '' : String(v);
  }
  return out;
}

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const { data: row, error } = await supabase
    .from('business_model_canvases')
    .select('id, blocks, ai_feedback, ai_feedback_at, feedback_snapshots, updated_at, created_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error?.message?.includes('does not exist') || error?.code === '42P01') {
    return NextResponse.json({ error: 'Run database migration 010_business_model_canvas.sql' }, { status: 503 });
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (!row) {
    const { data: inserted, error: insErr } = await supabase
      .from('business_model_canvases')
      .insert({ user_id: user.id, blocks: {} })
      .select('id, blocks, ai_feedback, ai_feedback_at, feedback_snapshots, updated_at, created_at')
      .single();
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
    return NextResponse.json({ ...inserted, blocks: normalizeBlocks(inserted.blocks) });
  }

  return NextResponse.json({ ...row, blocks: normalizeBlocks(row.blocks) });
}

export async function PATCH(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'founder') {
    return NextResponse.json({ error: 'Founders only' }, { status: 403 });
  }

  const body = (await request.json()) as { blocks?: Record<string, string> };
  if (!body.blocks || typeof body.blocks !== 'object') {
    return NextResponse.json({ error: 'blocks object required' }, { status: 400 });
  }

  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.blocks)) {
    if (typeof v === 'string' && v.length > 12000) {
      return NextResponse.json({ error: `Block ${k} is too long` }, { status: 400 });
    }
    safe[k] = typeof v === 'string' ? v : '';
  }

  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from('business_model_canvases')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existing) {
    const { data: inserted, error: insErr } = await supabase
      .from('business_model_canvases')
      .insert({ user_id: user.id, blocks: safe, updated_at: now })
      .select('id, blocks, ai_feedback, ai_feedback_at, updated_at')
      .single();
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
    return NextResponse.json({ ...inserted, blocks: normalizeBlocks(inserted.blocks) });
  }

  const { data: updated, error } = await supabase
    .from('business_model_canvases')
    .update({ blocks: safe, updated_at: now })
    .eq('user_id', user.id)
    .select('id, blocks, ai_feedback, ai_feedback_at, updated_at')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ...updated, blocks: normalizeBlocks(updated.blocks) });
}

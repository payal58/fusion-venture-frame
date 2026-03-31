import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;
  const { id } = await ctx.params;

  const body = (await request.json()) as {
    scheduled_at?: string;
    duration_minutes?: number;
    meeting_url?: string | null;
    notes?: string | null;
    status?: 'scheduled' | 'completed' | 'cancelled';
  };

  const updates: Record<string, unknown> = {};
  if (body.scheduled_at !== undefined) updates.scheduled_at = body.scheduled_at;
  if (body.duration_minutes !== undefined) updates.duration_minutes = body.duration_minutes;
  if (body.meeting_url !== undefined) updates.meeting_url = body.meeting_url;
  if (body.notes !== undefined) updates.notes = body.notes;
  if (body.status !== undefined) updates.status = body.status;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No updates' }, { status: 400 });
  }

  const { data, error } = await supabase.from('scheduled_meetings').update(updates).eq('id', id).select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json(data);
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;
  const { id } = await ctx.params;

  const { error } = await supabase.from('scheduled_meetings').delete().eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

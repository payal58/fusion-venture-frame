import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;

  const founderId = request.nextUrl.searchParams.get('founder_id');

  let q = supabase
    .from('scheduled_meetings')
    .select(
      'id, founder_id, admin_id, response_set_id, user_task_id, scheduled_at, duration_minutes, meeting_url, notes, status, created_at'
    )
    .order('scheduled_at', { ascending: true });

  if (founderId) {
    q = q.eq('founder_id', founderId);
  }

  const { data, error } = await q;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const meetings = data ?? [];
  const founderIds = [...new Set(meetings.map((m) => m.founder_id))];
  if (founderIds.length === 0) {
    return NextResponse.json([]);
  }

  const { data: profiles } = await supabase.from('profiles').select('id, email, full_name').in('id', founderIds);
  const byId = Object.fromEntries((profiles ?? []).map((p) => [p.id, p]));

  return NextResponse.json(
    meetings.map((m) => ({
      ...m,
      founder: byId[m.founder_id] ?? null,
    }))
  );
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase, userId: adminUserId } = admin.ctx;

  const body = (await request.json()) as {
    founder_id?: string;
    response_set_id?: string | null;
    user_task_id?: string | null;
    scheduled_at?: string;
    duration_minutes?: number;
    meeting_url?: string | null;
    notes?: string | null;
  };

  if (!body.founder_id?.trim() || !body.scheduled_at?.trim()) {
    return NextResponse.json({ error: 'founder_id and scheduled_at are required' }, { status: 400 });
  }

  const row = {
    founder_id: body.founder_id.trim(),
    admin_id: adminUserId,
    response_set_id: body.response_set_id?.trim() || null,
    user_task_id: body.user_task_id?.trim() || null,
    scheduled_at: body.scheduled_at.trim(),
    duration_minutes: body.duration_minutes && body.duration_minutes > 0 ? body.duration_minutes : 30,
    meeting_url: body.meeting_url?.trim() || null,
    notes: body.notes?.trim() || null,
    status: 'scheduled' as const,
  };

  const { data, error } = await supabase.from('scheduled_meetings').insert(row).select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

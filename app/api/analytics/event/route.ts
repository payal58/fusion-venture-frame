import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json()) as {
    event_type?: string;
    path?: string;
    duration_ms?: number;
    meta?: Record<string, unknown>;
  };
  const event_type = body.event_type ?? 'page_view';
  const { error } = await supabase.from('analytics_events').insert({
    user_id: user.id,
    event_type,
    path: body.path ?? null,
    duration_ms: body.duration_ms ?? null,
    meta: body.meta ?? {},
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

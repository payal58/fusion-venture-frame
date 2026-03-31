import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: rows, error } = await supabase
    .from('user_roadmap_tasks')
    .select('*')
    .eq('user_id', user.id)
    // AI-only: hide any legacy template-based items
    .is('template_id', null)
    .order('created_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const tasks = rows ?? [];
  if (tasks.length === 0) {
    return NextResponse.json([]);
  }

  const templateIds = [
    ...new Set(
      tasks
        .map((t) => (t as { template_id?: string | null }).template_id ?? null)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const { data: templates } =
    templateIds.length > 0
      ? await supabase
          .from('roadmap_templates')
          .select('id, title, description, timeframe, order_index')
          .in('id', templateIds)
      : { data: [] as unknown[] };

  const tplById = Object.fromEntries(
    ((templates ?? []) as { id: string; title: string; description: string | null; timeframe: string | null; order_index: number }[]).map(
      (t) => [t.id, t]
    )
  );

  const merged = tasks.map((t) => {
    const task = t as unknown as {
      template_id?: string | null;
      title?: string | null;
      description?: string | null;
      timeframe?: string | null;
      personalized_title?: string | null;
      personalized_description?: string | null;
      personalized_timeframe?: string | null;
    };
    const tpl = task.template_id ? (tplById[task.template_id] ?? null) : null;
    return {
      ...t,
      template: tpl,
      display_title: task.personalized_title ?? task.title ?? tpl?.title ?? null,
      display_description: task.personalized_description ?? task.description ?? tpl?.description ?? null,
      display_timeframe: task.personalized_timeframe ?? task.timeframe ?? tpl?.timeframe ?? null,
    };
  });

  return NextResponse.json(merged);
}

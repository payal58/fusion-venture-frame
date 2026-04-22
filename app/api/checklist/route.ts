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
    .from('user_checklist_tasks')
    .select('id, user_id, template_id, status, title, description, personalized_title, personalized_description, consultant_feedback, updated_at, created_at, order_index')
    .eq('user_id', user.id)
    // AI-only: hide any legacy template-based tasks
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
  const taskIds = tasks.map((t) => t.id);

  const [{ data: templates }, { data: evidenceRows }] = await Promise.all([
    templateIds.length > 0
      ? supabase.from('checklist_templates').select('id, title, description, order_index').in('id', templateIds)
      : Promise.resolve({ data: [] as unknown[], error: null } as never),
    supabase
      .from('task_evidence')
      .select('id, user_task_id, file_name, created_at')
      .in('user_task_id', taskIds)
      .order('created_at', { ascending: false }),
  ]);

  const tplById = Object.fromEntries((templates ?? []).map((t) => [t.id, t]));
  const evidenceByTask = new Map<string, { id: string; file_name: string | null; created_at: string }[]>();
  for (const e of evidenceRows ?? []) {
    const row = e as { user_task_id: string; id: string; file_name: string | null; created_at: string };
    const list = evidenceByTask.get(row.user_task_id) ?? [];
    list.push({ id: row.id, file_name: row.file_name, created_at: row.created_at });
    evidenceByTask.set(row.user_task_id, list);
  }

  const merged = tasks.map((t) => {
    const tid = t.id as string;
    const raw = evidenceByTask.get(tid) ?? [];
    const evidence = [...raw].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const task = t as unknown as {
      template_id?: string | null;
      title?: string | null;
      description?: string | null;
      personalized_title?: string | null;
      personalized_description?: string | null;
    };
    const tpl = task.template_id ? (tplById[task.template_id] ?? null) : null;
    return {
      ...t,
      template: tpl,
      display_title: task.personalized_title ?? task.title ?? tpl?.title ?? null,
      display_description: task.personalized_description ?? task.description ?? tpl?.description ?? null,
      evidence,
    };
  });

  return NextResponse.json(merged);
}

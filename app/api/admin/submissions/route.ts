import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

/** Checklist / task activity: all non-pending tasks (started, in progress, submitted, reviewed). */
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;

  const { supabase } = admin.ctx;

  const { data: tasks, error } = await supabase
    .from('user_checklist_tasks')
    .select('*')
    .neq('status', 'pending')
    .order('updated_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = tasks ?? [];
  if (rows.length === 0) {
    return NextResponse.json([]);
  }

  const byUser = new Map<string, Record<string, unknown>[]>();
  for (const t of rows) {
    const uid = t.user_id as string;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid)!.push(t as Record<string, unknown>);
  }

  const userIds = [...byUser.keys()];
  const { data: profiles } = await supabase.from('profiles').select('id, email, full_name').in('id', userIds);
  const profileById = Object.fromEntries((profiles ?? []).map((p) => [p.id, p]));

  const list = userIds.map((user_id) => {
    const founderTasks = byUser.get(user_id)!;
    let lastActivity: string | null = null;
    let withFeedback = 0;
    for (const t of founderTasks) {
      const u = t.updated_at as string | undefined;
      if (u && (!lastActivity || new Date(u) > new Date(lastActivity))) lastActivity = u;
      const adminFb = (t.admin_feedback as string | null | undefined)?.trim();
      const consultantFb = (t.consultant_feedback as string | null | undefined)?.trim();
      if (adminFb || consultantFb) withFeedback += 1;
    }
    const p = profileById[user_id];
    return {
      user_id,
      founder_email: p?.email ?? null,
      founder_name: p?.full_name ?? null,
      active_task_count: founderTasks.length,
      last_activity_at: lastActivity,
      tasks_with_admin_feedback: withFeedback,
    };
  });

  list.sort((a, b) => {
    const ta = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0;
    const tb = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0;
    return tb - ta;
  });

  return NextResponse.json(list);
}

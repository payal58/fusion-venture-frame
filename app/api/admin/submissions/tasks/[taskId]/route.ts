import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

type Ctx = { params: Promise<{ taskId: string }> };

/** Admin feedback on a checklist task (`user_checklist_tasks.id`). */
export async function PATCH(request: NextRequest, ctx: Ctx) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase, userId: adminUserId } = admin.ctx;
  const { taskId } = await ctx.params;

  const body = (await request.json()) as { admin_feedback?: string; send_feedback?: boolean };
  const feedback = body.admin_feedback ?? '';

  const { data: existing } = await supabase.from('user_checklist_tasks').select('id').eq('id', taskId).maybeSingle();
  if (!existing) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('user_checklist_tasks')
    .update({
      admin_feedback: feedback.trim() || null,
      admin_feedback_at: feedback.trim() ? now : null,
      admin_feedback_by: feedback.trim() ? adminUserId : null,
      admin_feedback_sent_at: body.send_feedback ? now : null,
      updated_at: now,
    })
    .eq('id', taskId);

  if (error) {
    // Backwards compatibility: older DBs might not have admin_feedback_sent_at yet.
    const mentionsMissingSentCol = error.message?.toLowerCase().includes('admin_feedback_sent_at') || error.message?.toLowerCase().includes('column');
    if (mentionsMissingSentCol) {
      const { error: error2 } = await supabase
        .from('user_checklist_tasks')
        .update({
          admin_feedback: feedback.trim() || null,
          admin_feedback_at: feedback.trim() ? now : null,
          admin_feedback_by: feedback.trim() ? adminUserId : null,
          updated_at: now,
        })
        .eq('id', taskId);
      if (error2) {
        return NextResponse.json({ error: error2.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, sent_at_skipped: true });
    }

    const hint =
      error.message?.includes('admin_feedback') || error.message?.includes('column')
        ? ' Run database migration: add admin_feedback columns to user_checklist_tasks (see database/migrations/003_checklist_task_admin.sql).'
        : '';
    return NextResponse.json({ error: `${error.message}${hint}` }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

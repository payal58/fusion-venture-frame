import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { taskId } = await params;
  const body = await request.json();
  const { status, consultant_feedback: bodyFeedback } = body;
  const consultant_feedback = bodyFeedback ?? body.feedback;

  const updates: { status?: string; consultant_feedback?: string; consultant_id?: string; reviewed_at?: string; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };
  if (status !== undefined) updates.status = status;
  if (consultant_feedback !== undefined) updates.consultant_feedback = consultant_feedback;

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  const isConsultant = profile?.role === 'consultant';

  if (isConsultant && (status === 'approved' || status === 'rejected')) {
    updates.consultant_id = user.id;
    updates.reviewed_at = new Date().toISOString();
  }

  let query = supabase.from('user_checklist_tasks').update(updates).eq('id', taskId);
  if (!isConsultant) {
    query = query.eq('user_id', user.id);
  }
  const { data, error } = await query.select('*').single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (data && isConsultant && (status === 'approved' || status === 'rejected')) {
    await supabase.from('submission_reviews').upsert(
      {
        user_task_id: taskId,
        consultant_id: user.id,
        status,
        feedback: consultant_feedback ?? null,
      },
      { onConflict: 'user_task_id' }
    );
  }
  return NextResponse.json(data);
}

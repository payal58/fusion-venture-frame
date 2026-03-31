import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

/** Latest admin feedback on a checklist task + upcoming meetings for founders; empty payload for other roles. */
export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();

  if (profile?.role !== 'founder') {
    return NextResponse.json({
      task_feedback: null,
      upcoming_meetings: [],
    });
  }

  const { data: taskRows } = await supabase.from('user_checklist_tasks').select('*').eq('user_id', user.id);

  const withFeedback = (taskRows ?? [])
    .filter((t) => {
      const af = (t as Record<string, unknown>).admin_feedback;
      const sentAt = (t as Record<string, unknown>).admin_feedback_sent_at;
      const at = (t as Record<string, unknown>).admin_feedback_at;
      // Backwards compatibility: if older rows exist without admin_feedback_sent_at,
      // still show feedback when admin_feedback_at is present.
      return typeof af === 'string' && af.trim().length > 0 && (Boolean(sentAt) || Boolean(at));
    })
    .sort((a, b) => {
      const ta = new Date(
        ((a as Record<string, unknown>).admin_feedback_at as string) || 0
      ).getTime();
      const tb = new Date(
        ((b as Record<string, unknown>).admin_feedback_at as string) || 0
      ).getTime();
      return tb - ta;
    });

  let task_feedback: {
    task_id: string;
    task_title: string;
    admin_feedback: string;
    admin_feedback_at: string | null;
  } | null = null;

  const latest = withFeedback[0] as Record<string, unknown> | undefined;
  if (latest) {
    const tplId = latest.template_id as string;
    const { data: tpl } = await supabase.from('checklist_templates').select('title').eq('id', tplId).maybeSingle();
    const title =
      (latest.personalized_title as string | null) || tpl?.title || 'Checklist task';
    task_feedback = {
      task_id: latest.id as string,
      task_title: title,
      admin_feedback: latest.admin_feedback as string,
      admin_feedback_at: (latest.admin_feedback_at as string | null) ?? null,
    };
  }

  const now = new Date().toISOString();
  const { data: meetings } = await supabase
    .from('scheduled_meetings')
    .select('id, scheduled_at, duration_minutes, meeting_url, notes, status, created_at')
    .eq('founder_id', user.id)
    .in('status', ['scheduled'])
    .gte('scheduled_at', now)
    .order('scheduled_at', { ascending: true })
    .limit(10);

  return NextResponse.json({
    task_feedback,
    upcoming_meetings: meetings ?? [],
  });
}

import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

type Ctx = { params: Promise<{ founderId: string }> };

/** One founder: all non-pending checklist tasks + meetings + profile + stage. */
export async function GET(request: NextRequest, ctx: Ctx) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;
  const { founderId } = await ctx.params;

  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select(
      'id, email, full_name, faculty, program, degree_level, skills, past_startups_count, startup_idea_status, created_at'
    )
    .eq('id', founderId)
    .maybeSingle();

  if (profileErr) {
    return NextResponse.json({ error: profileErr.message }, { status: 500 });
  }
  if (!profile) {
    return NextResponse.json({ error: 'Founder not found' }, { status: 404 });
  }

  const { data: taskRows, error: tasksErr } = await supabase
    .from('user_checklist_tasks')
    .select('*')
    .eq('user_id', founderId)
    .neq('status', 'pending')
    .order('updated_at', { ascending: false });

  if (tasksErr) {
    return NextResponse.json({ error: tasksErr.message }, { status: 500 });
  }

  const tasks = taskRows ?? [];
  const templateIds = [...new Set(tasks.map((r) => r.template_id).filter(Boolean))] as string[];
  const taskIds = tasks.map((r) => r.id);

  const [
    { data: templates },
    { data: evidenceRows },
    { data: stage },
    { data: meetings },
    { data: startupProfile },
    { data: latestSubmission },
  ] = await Promise.all([
    templateIds.length
      ? supabase.from('checklist_templates').select('id, title, description, stage').in('id', templateIds)
      : Promise.resolve({ data: [] as { id: string; title: string; description: string | null; stage: string }[] }),
    taskIds.length
      ? supabase.from('task_evidence').select('id, user_task_id, file_name, storage_path, created_at').in('user_task_id', taskIds)
      : Promise.resolve({ data: [] as { id: string; user_task_id: string; file_name: string | null; storage_path: string; created_at: string }[] }),
    supabase
      .from('business_stage')
      .select('stage, score, submitted_at, inferred_industry, stage_rationale')
      .eq('user_id', founderId)
      .maybeSingle(),
    supabase
      .from('scheduled_meetings')
      .select(
        'id, scheduled_at, duration_minutes, meeting_url, notes, status, created_at, response_set_id, user_task_id'
      )
      .eq('founder_id', founderId)
      .order('scheduled_at', { ascending: true }),
    supabase.from('founder_startup_profiles').select('*').eq('user_id', founderId).maybeSingle(),
    supabase
      .from('response_sets')
      .select('id, submitted_at, questionnaire_id, status')
      .eq('user_id', founderId)
      .eq('status', 'submitted')
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const templateById = Object.fromEntries((templates ?? []).map((t) => [t.id, t]));
  const evidenceByTask = new Map<string, { id: string; file_name: string | null; storage_path: string; created_at: string }[]>();
  for (const e of evidenceRows ?? []) {
    const row = e as { user_task_id: string; id: string; file_name: string | null; storage_path: string; created_at: string };
    const list = evidenceByTask.get(row.user_task_id) ?? [];
    list.push({ id: row.id, file_name: row.file_name, storage_path: row.storage_path, created_at: row.created_at });
    evidenceByTask.set(row.user_task_id, list);
  }

  const taskPayloads = tasks.map((task) => {
    const tmpl = task.template_id ? templateById[task.template_id as string] : null;
    const taskTitle =
      (task.personalized_title as string | null) ||
      tmpl?.title ||
      (task as { title?: string | null }).title ||
      'Checklist task';
    const ev = evidenceByTask.get(task.id as string) ?? [];
    const sorted = [...ev].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return {
      task: {
        id: task.id,
        status: task.status,
        personalized_title: task.personalized_title,
        personalized_description: task.personalized_description,
        consultant_feedback: task.consultant_feedback,
        reviewed_at: task.reviewed_at,
        admin_feedback: (task as { admin_feedback?: string | null }).admin_feedback ?? null,
        admin_feedback_at: (task as { admin_feedback_at?: string | null }).admin_feedback_at ?? null,
        admin_feedback_sent_at: (task as { admin_feedback_sent_at?: string | null }).admin_feedback_sent_at ?? null,
        admin_feedback_by: (task as { admin_feedback_by?: string | null }).admin_feedback_by ?? null,
        updated_at: task.updated_at,
        created_at: task.created_at,
      },
      template: tmpl
        ? { id: tmpl.id, title: tmpl.title, description: tmpl.description, stage: tmpl.stage }
        : null,
      display_title: taskTitle,
      evidence: sorted,
    };
  });

  const aiNotes: string[] = [];
  const st = stage as { inferred_industry?: string | null; stage_rationale?: string | null } | null;
  if (st?.inferred_industry) aiNotes.push(`Inferred industry: ${st.inferred_industry}`);
  if (st?.stage_rationale) aiNotes.push(st.stage_rationale);

  return NextResponse.json({
    founder: profile,
    startup: startupProfile ?? null,
    latest_submission: latestSubmission ?? null,
    stage: stage ?? null,
    meetings: meetings ?? [],
    tasks: taskPayloads,
    ai_insights: aiNotes,
  });
}

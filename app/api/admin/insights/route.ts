import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;

  const now = Date.now();
  const d1 = new Date(now - 1 * 86400000).toISOString();
  const d7 = new Date(now - 7 * 86400000).toISOString();
  const d30 = new Date(now - 30 * 86400000).toISOString();
  const inactiveDays = 14;
  const stale = new Date(now - inactiveDays * 86400000).toISOString();

  const [
    foundersRes,
    submittedRs,
    draftRs,
    stagesRes,
    tasksRes,
    analyticsRes,
    profilesFaculty,
  ] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'founder'),
    supabase.from('response_sets').select('user_id, submitted_at, status').eq('status', 'submitted'),
    supabase.from('response_sets').select('user_id').eq('status', 'draft'),
    supabase.from('business_stage').select('stage, user_id'),
    supabase.from('user_checklist_tasks').select('id, user_id, status, updated_at'),
    supabase.from('analytics_events').select('user_id, path, event_type, created_at').gte('created_at', d30),
    supabase.from('profiles').select('faculty').eq('role', 'founder').not('faculty', 'is', null),
  ]);

  const founders = foundersRes.count ?? 0;
  const submittedRows = submittedRs.data ?? [];
  const submittedUserIds = new Set(submittedRows.map((r: { user_id: string }) => r.user_id));
  const questionnaireCompletionRate = founders > 0 ? Math.round((submittedUserIds.size / founders) * 1000) / 10 : 0;

  const draftRows = draftRs.data ?? [];
  const draftsNotSubmitted = new Set(draftRows.map((r: { user_id: string }) => r.user_id)).size;

  const stageCounts: Record<string, number> = {};
  for (const row of stagesRes.data ?? []) {
    const s = (row as { stage: string }).stage;
    stageCounts[s] = (stageCounts[s] ?? 0) + 1;
  }

  const tasks = (tasksRes.data ?? []) as { status: string; user_id: string; updated_at?: string | null }[];
  const byStatus = tasks.reduce(
    (acc, t) => {
      acc[t.status] = (acc[t.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const submittedTasks = tasks.filter((t) => t.status === 'submitted').length;
  const approvedTasks = tasks.filter((t) => t.status === 'approved').length;
  const taskApprovalRate =
    submittedTasks + approvedTasks > 0
      ? Math.round((approvedTasks / (submittedTasks + approvedTasks)) * 1000) / 10
      : 0;

  const checklistStarted = tasks.filter((t) => t.status !== 'pending').length;
  const checklistCompleted = approvedTasks;
  const checklistCompletionRate =
    checklistStarted > 0 ? Math.round((checklistCompleted / checklistStarted) * 1000) / 10 : 0;

  const analyticsRows = (analyticsRes.data ?? []) as { user_id: string | null; path: string | null; created_at: string }[];
  const dau = new Set(analyticsRows.filter((a) => a.created_at >= d1).map((a) => a.user_id).filter(Boolean)).size;
  const wau = new Set(analyticsRows.filter((a) => a.created_at >= d7).map((a) => a.user_id).filter(Boolean)).size;
  const mau = new Set(analyticsRows.map((a) => a.user_id).filter(Boolean)).size;

  const pathCounts: Record<string, number> = {};
  for (const a of analyticsRows) {
    const p = a.path || '/';
    pathCounts[p] = (pathCounts[p] ?? 0) + 1;
  }
  const topPaths = Object.entries(pathCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([path, count]) => ({ path, count }));

  const facultyCounts: Record<string, number> = {};
  for (const row of profilesFaculty.data ?? []) {
    const f = (row as { faculty: string | null }).faculty;
    if (f) facultyCounts[f] = (facultyCounts[f] ?? 0) + 1;
  }

  const taskUpdatesStale = tasks.filter((t) => t.updated_at && new Date(t.updated_at).toISOString() < stale).length;

  const usersNeverSubmitted = Math.max(0, founders - submittedUserIds.size);

  return NextResponse.json({
    funnel: {
      founders,
      questionnaire_completed_users: submittedUserIds.size,
      questionnaire_completion_rate_pct: questionnaireCompletionRate,
      draft_in_progress_users: draftsNotSubmitted,
      users_never_submitted_questionnaire: usersNeverSubmitted,
      stage_distribution: stageCounts,
      checklist_started_tasks: checklistStarted,
      checklist_approved_tasks: checklistCompleted,
      checklist_completion_rate_pct: checklistCompletionRate,
      task_submitted_count: submittedTasks,
      task_approved_count: approvedTasks,
      task_approval_rate_pct: taskApprovalRate,
    },
    engagement: {
      dau,
      wau,
      mau,
      analytics_events_sample_days: 30,
      note: 'Session length and per-feature time require extended client tracking; page views are recorded when Analytics is enabled.',
    },
    feature_usage: {
      top_paths: topPaths,
      task_status_breakdown: byStatus,
    },
    resources: {
      message: 'Track resource_download events via analytics (optional) for download counts.',
    },
    risk: {
      inactive_task_updates_14d: taskUpdatesStale,
      users_without_submission: usersNeverSubmitted,
    },
    segmentation: {
      faculty_counts: facultyCounts,
    },
  });
}

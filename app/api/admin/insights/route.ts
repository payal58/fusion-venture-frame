import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';

function startOfDayIso(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  return x.toISOString();
}

function dayKeyUtc(iso: string) {
  const d = new Date(iso);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0)).toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;

  const now = Date.now();
  const d1 = new Date(now - 1 * 86400000).toISOString();
  const d7 = new Date(now - 7 * 86400000).toISOString();
  const d30 = new Date(now - 30 * 86400000).toISOString();
  const d60 = new Date(now - 60 * 86400000).toISOString();
  const todayStart = startOfDayIso(new Date());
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
    aiJobsTodayRes,
    aiJobs7dRes,
  ] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'founder'),
    supabase.from('response_sets').select('user_id, submitted_at, status').eq('status', 'submitted'),
    supabase.from('response_sets').select('user_id').eq('status', 'draft'),
    supabase.from('business_stage').select('stage, user_id'),
    supabase.from('user_checklist_tasks').select('id, user_id, status, updated_at'),
    supabase.from('analytics_events').select('user_id, path, event_type, created_at').gte('created_at', d30),
    supabase.from('profiles').select('faculty').eq('role', 'founder').not('faculty', 'is', null),
    supabase.from('ai_jobs').select('id, status, created_at', { count: 'exact' }).gte('created_at', todayStart),
    supabase.from('ai_jobs').select('id, status, created_at').gte('created_at', d7),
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

  const aiJobsToday = (aiJobsTodayRes.data ?? []) as { status: string; created_at: string }[];
  const aiUsageToday = aiJobsToday.length;
  const aiFailuresToday = aiJobsToday.filter((j) => j.status === 'failed').length;

  const aiJobs7d = (aiJobs7dRes.data ?? []) as { status: string; created_at: string }[];
  const ai7dByDay: Record<string, { total: number; failed: number }> = {};
  for (const j of aiJobs7d) {
    const k = dayKeyUtc(j.created_at);
    if (!ai7dByDay[k]) ai7dByDay[k] = { total: 0, failed: 0 };
    ai7dByDay[k]!.total += 1;
    if (j.status === 'failed') ai7dByDay[k]!.failed += 1;
  }

  const task60d = tasks.filter((t) => (t.updated_at ?? '') >= d60);
  const taskByDay: Record<string, { submitted: number; approved: number }> = {};
  for (const t of task60d) {
    if (!t.updated_at) continue;
    const k = dayKeyUtc(t.updated_at);
    if (!taskByDay[k]) taskByDay[k] = { submitted: 0, approved: 0 };
    if (t.status === 'submitted') taskByDay[k]!.submitted += 1;
    if (t.status === 'approved') taskByDay[k]!.approved += 1;
  }

  const pendingReviewTasks = tasks
    .filter((t) => t.status === 'submitted')
    .sort((a, b) => new Date(b.updated_at ?? 0).getTime() - new Date(a.updated_at ?? 0).getTime())
    .slice(0, 25) as { user_id: string; status: string; updated_at?: string | null; id?: string }[];

  const pendingUserIds = [...new Set(pendingReviewTasks.map((t) => t.user_id))];
  const { data: pendingProfiles } =
    pendingUserIds.length > 0
      ? await supabase.from('profiles').select('id, email, full_name').in('id', pendingUserIds)
      : { data: [] as any[] };
  const pendingProfileById = Object.fromEntries((pendingProfiles ?? []).map((p: any) => [p.id, p]));

  const pendingReviews = pendingReviewTasks.map((t) => {
    const p = pendingProfileById[t.user_id];
    return {
      user_id: t.user_id,
      task_id: (t as any).id ?? null,
      updated_at: t.updated_at ?? null,
      founder_name: p?.full_name ?? null,
      founder_email: p?.email ?? null,
    };
  });

  const needsAttention = [
    {
      key: 'users_never_submitted_questionnaire',
      label: 'Never submitted questionnaire',
      count: usersNeverSubmitted,
      severity: usersNeverSubmitted > 0 ? 'high' : 'ok',
    },
    {
      key: 'inactive_task_updates_14d',
      label: `Stale task updates (${inactiveDays}d)`,
      count: taskUpdatesStale,
      severity: taskUpdatesStale > 0 ? 'medium' : 'ok',
    },
    {
      key: 'ai_failures_today',
      label: 'AI failures today',
      count: aiFailuresToday,
      severity: aiFailuresToday > 0 ? 'medium' : 'ok',
    },
    {
      key: 'pending_reviews',
      label: 'Pending task reviews',
      count: tasks.filter((t) => t.status === 'submitted').length,
      severity: tasks.filter((t) => t.status === 'submitted').length > 0 ? 'medium' : 'ok',
    },
  ];

  return NextResponse.json({
    kpis: {
      total_founders: founders,
      active_users: dau,
      completion_rate_pct: questionnaireCompletionRate,
      ai_usage_today: aiUsageToday,
    },
    funnel: {
      founders,
      signup_to_submit: {
        signups_total: founders,
        submitted_users_total: submittedUserIds.size,
        conversion_rate_pct: questionnaireCompletionRate,
      },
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
    task_completion: {
      window_days: 60,
      by_day: Object.entries(taskByDay)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([day, v]) => ({ day, submitted: v.submitted, approved: v.approved })),
    },
    engagement: {
      dau,
      wau,
      mau,
      analytics_events_sample_days: 30,
      note: 'Session length and per-feature time require extended client tracking; page views are recorded when Analytics is enabled.',
    },
    ai: {
      usage_today: aiUsageToday,
      failures_today: aiFailuresToday,
      by_day_7d: Object.entries(ai7dByDay)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([day, v]) => ({ day, total: v.total, failed: v.failed })),
    },
    reviews: {
      pending_reviews_count: tasks.filter((t) => t.status === 'submitted').length,
      pending_reviews: pendingReviews,
    },
    needs_attention: needsAttention,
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

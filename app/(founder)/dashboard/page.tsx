'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import type { TaskStatus } from '@/lib/types';

type ChecklistRow = {
  id: string;
  status: TaskStatus;
  template?: { title: string } | null;
};

export default function DashboardPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [stage, setStage] = useState<{
    stage: string;
    score: number;
    inferred_industry?: string | null;
    stage_rationale?: string | null;
  } | null>(null);
  const [checklistTasks, setChecklistTasks] = useState<ChecklistRow[]>([]);
  const [roadmapCount, setRoadmapCount] = useState<number | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);
  const [feedbackAt, setFeedbackAt] = useState<string | null>(null);
  const [feedbackTaskTitle, setFeedbackTaskTitle] = useState<string | null>(null);
  const [meetings, setMeetings] = useState<
    { id: string; scheduled_at: string; duration_minutes: number; meeting_url: string | null; notes: string | null }[]
  >([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const token = await getAccessToken();
      const headers = authHeaders(token);
      const [stageRes, checklistRes, roadmapRes, insightsRes] = await Promise.all([
        fetch('/api/stage', { headers }),
        fetch('/api/checklist', { headers }),
        fetch('/api/roadmap', { headers }),
        fetch('/api/founder/insights', { headers }),
      ]);
      if (stageRes.ok) {
        const data = await stageRes.json();
        if (data) {
          setStage({
            stage: data.stage,
            score: data.score,
            inferred_industry: data.inferred_industry ?? null,
            stage_rationale: data.stage_rationale ?? null,
          });
        }
      }
      if (checklistRes.ok) {
        const list = await checklistRes.json();
        setChecklistTasks(Array.isArray(list) ? list : []);
      }
      if (roadmapRes.ok) {
        const list = await roadmapRes.json();
        setRoadmapCount(Array.isArray(list) ? list.length : 0);
      }
      if (insightsRes.ok) {
        const ins = await insightsRes.json();
        const tf = ins?.task_feedback;
        if (tf?.admin_feedback) {
          setAdminFeedback(tf.admin_feedback);
          setFeedbackAt(tf.admin_feedback_at ?? null);
          setFeedbackTaskTitle(tf.task_title ?? null);
        } else {
          setAdminFeedback(null);
          setFeedbackAt(null);
          setFeedbackTaskTitle(null);
        }
        setMeetings(Array.isArray(ins?.upcoming_meetings) ? ins.upcoming_meetings : []);
      }
    })();
  }, [user, getAccessToken]);

  const displayName = useMemo(() => {
    const n = profile?.full_name?.trim();
    if (n) return n.split(' ')[0] ?? n;
    const email = user?.email?.split('@')[0];
    return email ? email.charAt(0).toUpperCase() + email.slice(1) : 'Founder';
  }, [profile?.full_name, user?.email]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const pendingTasks = useMemo(
    () => checklistTasks.filter((t) => t.status !== 'approved'),
    [checklistTasks]
  );
  const completedTasks = checklistTasks.filter((t) => t.status === 'approved').length;
  const pct = checklistTasks.length > 0 ? Math.round((completedTasks / checklistTasks.length) * 100) : 0;

  const stagePct = useMemo(() => {
    const s = stage?.stage?.toLowerCase() ?? '';
    if (s.includes('idea')) return 0.2;
    if (s.includes('validation')) return 0.45;
    if (s.includes('build')) return 0.55;
    if (s.includes('growth')) return 0.72;
    if (s.includes('scale')) return 0.88;
    return 0.35;
  }, [stage?.stage]);

  const previewTitles = useMemo(() => {
    const priority = ['rejected', 'submitted', 'in_progress', 'pending'] as const;
    const sorted = [...pendingTasks].sort((a, b) => {
      const ia = priority.indexOf(a.status as (typeof priority)[number]);
      const ib = priority.indexOf(b.status as (typeof priority)[number]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return sorted.slice(0, 5).map((t) => t.template?.title ?? 'Task');
  }, [pendingTasks]);

  if (loading) {
    return <LoadingState label="Loading your dashboard…" />;
  }
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  if (profile && profile.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied. This area is for founders.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-sky-100 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-900 ring-1 ring-sky-200">
              Active venture
            </span>
            {stage && (
              <span className="text-sm font-semibold text-[#062C4A]">
                Project · <span className="capitalize">{stage.stage.replace(/_/g, ' ')}</span>
              </span>
            )}
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#062C4A] md:text-4xl">
            {greeting}, {displayName}.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#555555] md:text-base">
            {stage
              ? `Your ${stage.stage.replace(/_/g, ' ')} phase is gaining momentum.`
              : 'Complete your assessment to unlock your stage and personalized plan.'}{' '}
            {pendingTasks.length > 0 ? (
              <>
                You have <span className="font-semibold text-[#062C4A]">{pendingTasks.length}</span> critical task
                {pendingTasks.length === 1 ? '' : 's'} pending on your checklist.
              </>
            ) : checklistTasks.length > 0 ? (
              <>Nice work — your checklist is clear for now.</>
            ) : (
              <>Your checklist will appear after you submit the questionnaire.</>
            )}
          </p>
        </div>
        <div className="h-24 w-full max-w-[10rem] shrink-0 rounded-2xl border border-dashed border-[#d0d7e0] bg-[#f4f6f9] lg:mx-0" aria-hidden />
      </div>

      {stage ? (
        <div className="mt-10 grid gap-4 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-2xl border border-[#0a3b5c]/20 bg-gradient-to-br from-[#062C4A] via-[#0b3555] to-[#1E5F8E] p-6 text-white shadow-xl lg:col-span-5">
            <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 text-5xl opacity-20" aria-hidden>
              🚀
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2D016]/95">Current phase</p>
            <p className="mt-3 text-2xl font-bold capitalize tracking-tight">{stage.stage.replace('_', ' ')}</p>
            {stage.stage_rationale && (
              <p className="mt-3 text-sm leading-relaxed text-white/90 line-clamp-4">{stage.stage_rationale}</p>
            )}
            <div className="mt-6">
              <div className="mb-1 flex justify-between text-xs font-semibold text-white/80">
                <span>Progress</span>
                <span className="rounded bg-[#F2D016]/20 px-2 py-0.5 text-[#F2D016]">
                  {Math.round(stagePct * 100)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#F2D016]"
                  style={{ width: `${Math.round(stagePct * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="vf-card flex flex-col justify-center p-6 shadow-[0_8px_30px_rgba(6,44,74,0.06)] lg:col-span-4">
            <h2 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Readiness score</h2>
            <p className="mt-2 text-4xl font-bold tabular-nums text-[#062C4A]">
              {stage.score}
              <span className="text-lg font-semibold text-[#888888]">/100</span>
            </p>
            <p className="mt-2 text-sm text-emerald-700">+ momentum as you complete Canvas & questionnaire</p>
            <p className="mt-3 text-sm text-[#666666]">
              Score improves as you complete Canvas, questionnaire, and checklist evidence.
            </p>
          </div>

          <div className="vf-card flex flex-col justify-between gap-3 p-6 shadow-[0_8px_30px_rgba(6,44,74,0.06)] lg:col-span-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Quick actions</p>
            <Link href="/questionnaire/assessment" className="vf-btn-outline w-full justify-center py-2.5 text-sm">
              Assessment
            </Link>
            <Link href="/roadmap" className="vf-btn-primary w-full justify-center py-2.5 text-sm">
              View roadmap →
            </Link>
          </div>
        </div>
      ) : (
        <div className="vf-card mt-10 p-6 md:p-8">
          <h2 className="text-lg font-semibold text-[#062C4A]">Get started</h2>
          <p className="mt-2 text-[#666666]">
            Complete the questionnaire to unlock your stage, personalized checklist, and roadmap.
          </p>
          <Link href="/questionnaire" className="vf-btn-primary mt-5 inline-flex px-6 py-2.5 text-sm">
            Start questionnaire
          </Link>
        </div>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Feedback on your checklist</h2>
            <Link href="/tasks" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
              View all
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_8px_30px_rgba(6,44,74,0.06)]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e8f4fc] text-sm font-bold text-[#1E5F8E]">
                  VF
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#062C4A]">Advisor</p>
                  <p className="text-xs text-[#888888]">{feedbackAt ? new Date(feedbackAt).toLocaleString() : '—'}</p>
                </div>
              </div>
              {adminFeedback ? (
                <>
                  {feedbackTaskTitle && <p className="mt-3 text-xs font-semibold text-[#1E5F8E]">{feedbackTaskTitle}</p>}
                  <p className="mt-2 text-sm leading-relaxed text-[#444444]">{adminFeedback}</p>
                  <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold text-[#1E5F8E]">
                    <Link href="/tasks" className="hover:underline">
                      Reply
                    </Link>
                    <Link href="/tasks" className="hover:underline">
                      Resolve
                    </Link>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm text-[#666666]">No advisor notes yet. Keep submitting checklist evidence.</p>
              )}
            </div>

            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_8px_30px_rgba(6,44,74,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#062C4A] text-lg" aria-hidden>
                    🤖
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#062C4A]">AI Co-Founder</p>
                    <span className="rounded bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-900">
                      System
                    </span>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#444444]">
                {stage?.stage_rationale
                  ? `Based on your stage (${stage.stage.replace(/_/g, ' ')}): ${stage.stage_rationale.slice(0, 220)}`
                  : 'Generate follow-ups in the questionnaire after intake — we’ll tailor nudges to your answers and business context.'}
                {stage?.stage_rationale && stage.stage_rationale.length > 220 ? '…' : ''}
              </p>
              <Link href="/questionnaire/assessment" className="mt-4 inline-block text-xs font-semibold text-[#1E5F8E] hover:underline">
                Open assessment →
              </Link>
            </div>
          </div>

          {meetings.length > 0 && (
            <div className="vf-card p-6">
              <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#1E5F8E]">Upcoming meetings</h2>
              <ul className="mt-4 space-y-3">
                {meetings.map((m) => (
                  <li key={m.id} className="rounded-xl border border-[#e8ecf2] bg-[#fafbfc] px-4 py-3">
                    <p className="font-medium text-[#062C4A]">{new Date(m.scheduled_at).toLocaleString()}</p>
                    <p className="text-xs text-[#666666]">{m.duration_minutes} minutes</p>
                    {m.notes && <p className="mt-2 text-sm text-[#555555]">{m.notes}</p>}
                    {m.meeting_url && (
                      <a
                        href={m.meeting_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline"
                      >
                        Join meeting
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#e8ecf2] bg-[#f4f6f9] p-5">
            <h3 className="text-sm font-bold text-[#062C4A]">Checklist summary</h3>
            <p className="mt-1 text-sm text-[#666666]">
              {pendingTasks.length > 0
                ? `${pendingTasks.length} task${pendingTasks.length === 1 ? '' : 's'} to work through`
                : 'You are caught up on approved tasks.'}
            </p>
            {previewTitles.length > 0 && (
              <ul className="mt-4 space-y-2">
                {previewTitles.map((t) => (
                  <li key={t} className="flex items-start gap-2 text-sm text-[#333333]">
                    <span className="mt-1 text-amber-500">!</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
            {checklistTasks.length > 0 && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs font-semibold text-[#666666]">
                  <span>Approved</span>
                  <span>
                    {completedTasks}/{checklistTasks.length}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#e0e4ea]">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] to-[#F2D016]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}
            <Link href="/tasks" className="mt-5 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline">
              Open checklist →
            </Link>
          </div>

          <div className="flex justify-center py-1">
        <Link
          href="/tasks"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#062C4A] text-2xl font-bold text-[#F2D016] shadow-lg ring-4 ring-[#f4f6f9]/0 hover:bg-[#0a3d66]"
              aria-label="Open checklist"
        >
              +
        </Link>
          </div>

          <div className="rounded-2xl border border-[#0a3b5c]/30 bg-gradient-to-br from-[#062C4A] to-[#0b3555] p-5 text-white shadow-xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F2D016]/95">Roadmap status</p>
            <p className="mt-2 text-2xl font-bold">{roadmapCount ?? '–'}</p>
            <p className="mt-1 text-sm text-white/85">
              {roadmapCount != null && roadmapCount > 0
                ? `milestones on your roadmap — keep the momentum.`
                : 'Milestones unlock after your assessment.'}
            </p>
        <Link
          href="/roadmap"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl border-2 border-white/80 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
        >
              Open roadmap planner
        </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

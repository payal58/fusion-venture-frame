'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { formatApiError } from '@/lib/client-api-error';
import { LoadingState } from '@/components/LoadingState';
import { ExpandableText } from '@/components/ExpandableText';
import { Markdown } from '@/components/Markdown';
import type { TaskStatus } from '@/lib/types';

type ChecklistRow = {
  id: string;
  status: TaskStatus;
  title?: string | null;
  template?: { title: string } | null;
  display_title?: string | null;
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
  const [notebookSnippet, setNotebookSnippet] = useState<string | null>(null);
  const [guidanceText, setGuidanceText] = useState<string | null>(null);
  const [guidanceLoading, setGuidanceLoading] = useState(true);
  const [guidanceError, setGuidanceError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;

    let cancelled = false;

    (async () => {
      setGuidanceLoading(true);
      const token = await getAccessToken();
      const headers = authHeaders(token);
      const [stageRes, checklistRes, roadmapRes, insightsRes, historyRes, guidanceRes] = await Promise.all([
        fetch('/api/stage', { headers }),
        fetch('/api/checklist', { headers }),
        fetch('/api/roadmap', { headers }),
        fetch('/api/founder/insights', { headers }),
        fetch('/api/questionnaire/context-history?scope=all', { headers }),
        fetch('/api/founder/guidance', { headers }),
      ]);
      if (cancelled) return;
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
      if (cancelled) return;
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
      if (historyRes.ok) {
        const hist = await historyRes.json();
        const rows = Array.isArray(hist) ? hist : [];
        const first = rows[0] as { business_plan_text?: string | null } | undefined;
        const t = first?.business_plan_text?.trim();
        setNotebookSnippet(t ? (t.length > 160 ? `${t.slice(0, 160)}…` : t) : null);
      }
      setGuidanceLoading(false);
      const g = await guidanceRes.json().catch(() => ({} as { guidance?: string; error?: string }));
      if (cancelled) return;
      if (guidanceRes.ok && typeof g?.guidance === 'string' && g.guidance.trim()) {
        setGuidanceText(g.guidance.trim());
        setGuidanceError(null);
      } else if (guidanceRes.status === 503) {
        setGuidanceText(null);
        setGuidanceError(typeof g?.error === 'string' ? g.error : 'Guidance is temporarily unavailable.');
      } else if (guidanceRes.status === 429) {
        setGuidanceText(null);
        setGuidanceError(formatApiError(g, 'Too many guidance requests. Please wait and refresh.'));
      } else {
        setGuidanceText(null);
        setGuidanceError(formatApiError(g, 'Could not load guidance.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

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
  const taskProgressPct =
    checklistTasks.length > 0 ? Math.round((completedTasks / checklistTasks.length) * 100) : 0;

  const previewTaskItems = useMemo(() => {
    const sorted = [...pendingTasks].sort((a, b) => a.id.localeCompare(b.id));
    return sorted.slice(0, 6).map((t) => {
      const raw = t.display_title ?? t.title ?? t.template?.title ?? '';
      const title = String(raw).trim() || 'Untitled task';
      return { id: t.id, title };
    });
  }, [pendingTasks]);

  const hasCompletedAssessment = Boolean(stage?.stage);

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
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight text-[#062C4A] md:text-4xl">
            {greeting}, {displayName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#555555] md:text-base">
            Here is a snapshot of your venture on VentureFrame.
            {stage ? (
              <>
                {' '}
                You are in the <span className="font-semibold capitalize text-[#062C4A]">{stage.stage.replace(/_/g, ' ')}</span> phase.
              </>
            ) : (
              <> Complete the assessment to unlock your checklist and roadmap.</>
            )}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-3 lg:w-auto lg:justify-end">
          <Link
            href="/questionnaire/assessment"
            className={`inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm ${
              !hasCompletedAssessment
                ? 'bg-[#F2D016] text-[#062C4A] ring-2 ring-[#062C4A]/20 hover:bg-[#e6c814]'
                : 'bg-[#062C4A] text-[#F2D016] hover:bg-[#0a3d66]'
            }`}
          >
            {hasCompletedAssessment ? 'Retake assessment' : 'Step 1 — Take assessment'}
          </Link>
          <Link
            href="/tasks"
            className="inline-flex items-center justify-center rounded-xl border-2 border-[#1E5F8E] bg-white px-5 py-2.5 text-sm font-semibold text-[#1E5F8E] shadow-sm hover:bg-[#f8fafc]"
          >
            Open checklist
          </Link>
        </div>
      </div>

      <section
        className="mt-8 rounded-2xl border border-[#e0e7ef] bg-gradient-to-br from-[#fffdf7] via-white to-[#f4f8fc] p-5 shadow-[0_4px_24px_rgba(6,44,74,0.06)] md:p-6"
        aria-labelledby="founder-path-heading"
      >
        <h2 id="founder-path-heading" className="text-sm font-bold uppercase tracking-[0.14em] text-[#062C4A]">
          How to use VentureFrame
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-[#555555]">
          <span className="font-semibold text-[#062C4A]">Start with the assessment</span> — it is the first step. Your answers
          shape your stage, checklist, and guidance. After that, work your checklist and explore the canvas and notebook.
        </p>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          <li
            className={`flex flex-col rounded-xl border p-4 ${
              !hasCompletedAssessment
                ? 'border-[#062C4A] bg-white shadow-[0_4px_16px_rgba(6,44,74,0.08)] ring-1 ring-[#062C4A]/15'
                : 'border-[#e8ecf2] bg-white/80'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Step 1 — Required first</span>
            <span className="mt-2 text-base font-bold text-[#062C4A]">Take the assessment</span>
            <span className="mt-1 flex-1 text-sm text-[#666666]">Share your idea in plain language. We generate follow-up questions and your plan.</span>
            <Link
              href="/questionnaire/assessment"
              className="mt-3 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline"
            >
              Go to assessment →
            </Link>
          </li>
          <li
            className={`flex flex-col rounded-xl border p-4 ${
              hasCompletedAssessment && checklistTasks.length > 0
                ? 'border-[#1E5F8E]/30 bg-white/80'
                : 'border-[#e8ecf2] bg-white/80'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Step 2</span>
            <span className="mt-2 text-base font-bold text-[#062C4A]">Work your checklist</span>
            <span className="mt-1 flex-1 text-sm text-[#666666]">Complete tasks with evidence; advisors can review when you submit.</span>
            <Link href="/tasks" className="mt-3 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline">
              Open checklist →
            </Link>
          </li>
          <li className="flex flex-col rounded-xl border border-[#e8ecf2] bg-white/80 p-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Step 3</span>
            <span className="mt-2 text-base font-bold text-[#062C4A]">Canvas &amp; notebook</span>
            <span className="mt-1 flex-1 text-sm text-[#666666]">Map your model and keep context in one place.</span>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-[#1E5F8E]">
              <Link href="/canvas" className="hover:underline">
                Canvas →
              </Link>
              <Link href="/questionnaire/context-history" className="hover:underline">
                Notebook →
              </Link>
            </div>
          </li>
        </ol>
      </section>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_4px_24px_rgba(6,44,74,0.06)]">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#888888]">Task progress</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#062C4A]">
            {checklistTasks.length > 0 ? (
              <>
                {completedTasks}/{checklistTasks.length}
              </>
            ) : (
              <span className="text-xl text-[#888888]">—</span>
            )}
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#eef1f5]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] to-[#F2D016]"
              style={{ width: checklistTasks.length > 0 ? `${taskProgressPct}%` : '0%' }}
            />
          </div>
          <p className="mt-2 text-xs text-[#666666]">Approved tasks</p>
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_4px_24px_rgba(6,44,74,0.06)]">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#888888]">Phase</p>
          <p className="mt-2 text-xl font-bold capitalize text-[#062C4A]">
            {stage ? stage.stage.replace(/_/g, ' ') : '—'}
          </p>
          <p className="mt-2 text-xs text-[#666666]">From your last assessment</p>
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_4px_24px_rgba(6,44,74,0.06)]">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#888888]">Roadmap</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#062C4A]">{roadmapCount ?? '—'}</p>
          <p className="mt-2 text-xs text-[#666666]">Milestones</p>
        </div>

        <div className="rounded-2xl border border-[#062C4A] bg-[#062C4A] p-5 text-white shadow-[0_8px_30px_rgba(6,44,74,0.2)]">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2D016]/90">Quick links</p>
          <ul className="mt-3 space-y-2 text-sm font-semibold">
            <li>
              <Link href="/canvas" className="flex items-center justify-between hover:text-[#F2D016]">
                Business Model Canvas <span aria-hidden>→</span>
              </Link>
            </li>
            <li>
              <Link href="/questionnaire/context-history" className="flex items-center justify-between hover:text-[#F2D016]">
                My Notebook <span aria-hidden>→</span>
              </Link>
            </li>
            <li>
              <Link href="/resources" className="flex items-center justify-between hover:text-[#F2D016]">
                Resources <span aria-hidden>→</span>
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="flex h-full flex-col rounded-2xl border border-[#e8ecf2] bg-white p-6 shadow-[0_4px_24px_rgba(6,44,74,0.06)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#062C4A]">My Notebook</h2>
            <Link href="/questionnaire/context-history" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
              View all
            </Link>
          </div>
          <p className="mt-1 text-sm text-[#666666]">Ideas, context, and snapshots we use to personalize your experience.</p>
          <div className="mt-4 flex-1 rounded-xl border border-dashed border-[#d0d7e0] bg-[#fafbfc] p-4 text-sm text-[#444444]">
            {notebookSnippet ? (
              <p className="line-clamp-5 leading-relaxed">{notebookSnippet}</p>
            ) : (
              <p className="text-[#888888]">No notes yet. Add context from the assessment or open My Notebook.</p>
            )}
          </div>
          <Link
            href="/questionnaire/context-history"
            className="mt-4 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline"
          >
            Open notebook →
          </Link>
        </div>

        <div className="flex h-full flex-col rounded-2xl border border-[#e8ecf2] bg-white p-6 shadow-[0_4px_24px_rgba(6,44,74,0.06)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#062C4A]">Business Model Canvas</h2>
            <Link href="/canvas" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
              View canvas
            </Link>
          </div>
          <p className="mt-1 text-sm text-[#666666]">
            Map how you create and capture value. AI feedback uses your assessment and notebook context.
          </p>
          <div className="mt-4 flex flex-1 flex-col justify-center rounded-xl bg-gradient-to-br from-[#e8f4fc] to-[#fafbfc] p-6 text-center">
            <p className="text-sm font-medium text-[#062C4A]">Practice your business model in one place.</p>
            <Link href="/canvas" className="vf-btn-primary mx-auto mt-4 inline-flex px-6 py-2.5 text-sm">
              Open Business Model Canvas
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Advisor feedback</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm">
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
                  <ExpandableText text={adminFeedback} className="mt-2 text-sm leading-relaxed text-[#333333]" maxChars={220} />
                  <Link href="/tasks" className="mt-4 inline-block text-xs font-semibold text-[#1E5F8E] hover:underline">
                    Go to checklist →
                  </Link>
                </>
              ) : (
                <p className="mt-3 text-sm text-[#666666]">No advisor notes yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f6f9] text-lg" aria-hidden>
                  💡
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#062C4A]">Guidance</p>
                  <p className="text-xs text-[#888888]">From VentureFrame</p>
                </div>
              </div>
              {guidanceLoading ? (
                <p className="mt-3 text-sm text-[#666666]">Loading guidance…</p>
              ) : guidanceText ? (
                <div className="mt-3 text-sm leading-relaxed text-[#333333]">
                  <Markdown text={guidanceText} />
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#666666]">
                  {guidanceError ?? 'Add your assessment and notebook context to get personalized guidance.'}
                </p>
              )}
            </div>
          </div>

          {meetings.length > 0 && (
            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#1E5F8E]">Upcoming meetings</h2>
              <ul className="mt-4 space-y-3">
                {meetings.map((m) => (
                  <li key={m.id} className="rounded-xl border border-[#e8ecf2] bg-[#fafbfc] px-4 py-3">
                    <p className="font-medium text-[#062C4A]">{new Date(m.scheduled_at).toLocaleString()}</p>
                    <p className="text-xs text-[#666666]">{m.duration_minutes} minutes</p>
                    {m.notes && <ExpandableText text={m.notes} className="mt-2 text-sm text-[#333333]" maxChars={120} />}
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

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[#062C4A]">Checklist</h3>
            <p className="mt-1 text-sm text-[#666666]">
              {pendingTasks.length > 0
                ? `${pendingTasks.length} open task${pendingTasks.length === 1 ? '' : 's'}`
                : checklistTasks.length > 0
                  ? 'No open tasks right now.'
                  : 'No tasks yet.'}
            </p>
            {previewTaskItems.length > 0 && (
              <ul className="mt-4 space-y-2">
                {previewTaskItems.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 text-sm text-[#333333]">
                    <span className="mt-0.5 text-[#F2D016]" aria-hidden>
                      ●
                    </span>
                    <span>{item.title}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/tasks" className="mt-5 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline">
              Open checklist →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

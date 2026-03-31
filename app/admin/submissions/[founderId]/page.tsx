'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type EvidenceRow = {
  id: string;
  file_name: string | null;
  storage_path: string;
  created_at: string;
};

type TaskBlock = {
  task: {
    id: string;
    status: string;
    personalized_title: string | null;
    personalized_description: string | null;
    consultant_feedback: string | null;
    reviewed_at: string | null;
    admin_feedback: string | null;
    admin_feedback_at: string | null;
    admin_feedback_sent_at?: string | null;
    updated_at: string;
  };
  template: { title: string; description: string | null; stage: string } | null;
  display_title: string;
  evidence: EvidenceRow[];
};

type FounderProfile = {
  id: string;
  email: string | null;
  full_name: string | null;
  faculty?: string | null;
  program?: string | null;
  degree_level?: string | null;
  skills?: string[] | null;
  past_startups_count?: number | null;
  startup_idea_status?: boolean | null;
  created_at?: string;
};

type StartupRow = {
  startup_name: string | null;
  industry: string | null;
  problem_statement: string | null;
  target_customer: string | null;
  team_size: number | null;
  founder_structure: string | null;
  revenue_status: string | null;
} | null;

type FounderDetail = {
  founder: FounderProfile;
  startup: StartupRow;
  latest_submission: { id: string; submitted_at: string | null; questionnaire_id: string } | null;
  stage: {
    stage: string;
    score: number;
    submitted_at?: string;
    inferred_industry?: string | null;
    stage_rationale?: string | null;
  } | null;
  tasks: TaskBlock[];
  meetings: {
    id: string;
    scheduled_at: string;
    duration_minutes: number;
    meeting_url: string | null;
    notes: string | null;
    status: string;
    response_set_id: string | null;
    user_task_id: string | null;
  }[];
  ai_insights: string[];
};

const statusLabel: Record<string, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
};

function stageLabel(s: string) {
  return s.replace(/_/g, ' ');
}

export default function AdminFounderSubmissionsPage() {
  const params = useParams();
  const founderId = params.founderId as string;
  const { user, profile, loading, getAccessToken } = useAuth();
  const [data, setData] = useState<FounderDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackByTask, setFeedbackByTask] = useState<Record<string, string>>({});
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);

  const [meetAt, setMeetAt] = useState('');
  const [duration, setDuration] = useState(30);
  const [meetUrl, setMeetUrl] = useState('');
  const [meetNotes, setMeetNotes] = useState('');
  const [meetTaskId, setMeetTaskId] = useState<string>('');

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch(`/api/admin/submissions/${founderId}`, { headers: authHeaders(token) });
    if (!res.ok) {
      setLoadError('Could not load founder.');
      return;
    }
    const json = (await res.json()) as FounderDetail;
    setData(json);
    const fb: Record<string, string> = {};
    for (const block of json.tasks ?? []) {
      fb[block.task.id] = block.task.admin_feedback ?? '';
    }
    setFeedbackByTask(fb);
    setLoadError(null);
  }, [getAccessToken, founderId]);

  useEffect(() => {
    if (!user || profile?.role !== 'admin') return;
    load();
  }, [user, profile?.role, load]);

  const openEvidenceFile = useCallback(
    async (evidenceId: string) => {
      const token = await getAccessToken();
      const res = await fetch(`/api/admin/evidence/download?id=${evidenceId}`, { headers: authHeaders(token) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return;
      if (j?.url) window.open(j.url, '_blank', 'noopener,noreferrer');
    },
    [getAccessToken]
  );

  const saveFeedback = async (taskId: string, e: FormEvent) => {
    e.preventDefault();
    setSavingTaskId(taskId);
    const token = await getAccessToken();
    const res = await fetch(`/api/admin/submissions/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({ admin_feedback: feedbackByTask[taskId] ?? '' }),
    });
    setSavingTaskId(null);
    if (res.ok) load();
  };

  const sendFeedback = async (taskId: string) => {
    setSavingTaskId(taskId);
    const token = await getAccessToken();
    const res = await fetch(`/api/admin/submissions/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        admin_feedback: feedbackByTask[taskId] ?? '',
        send_feedback: true,
      }),
    });
    setSavingTaskId(null);
    if (res.ok) load();
  };

  const scheduleMeeting = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !meetAt) return;
    setScheduling(true);
    const token = await getAccessToken();
    const scheduled_at = new Date(meetAt).toISOString();
    const res = await fetch('/api/admin/meetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        founder_id: data.founder.id,
        user_task_id: meetTaskId.trim() || null,
        response_set_id: null,
        scheduled_at,
        duration_minutes: duration,
        meeting_url: meetUrl.trim() || null,
        notes: meetNotes.trim() || null,
      }),
    });
    setScheduling(false);
    if (res.ok) {
      setMeetAt('');
      setMeetUrl('');
      setMeetNotes('');
      setMeetTaskId('');
      load();
    }
  };

  const updateMeetingStatus = async (meetingId: string, status: 'scheduled' | 'completed' | 'cancelled') => {
    const token = await getAccessToken();
    await fetch(`/api/admin/meetings/${meetingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({ status }),
    });
    load();
  };

  const taskOptions = useMemo(() => {
    if (!data?.tasks?.length) return [];
    return data.tasks.map((b) => ({ id: b.task.id, label: b.display_title }));
  }, [data?.tasks]);

  const submissionRef = useMemo(() => {
    if (!data?.latest_submission?.id) return '—';
    return `SUBMISSION #${data.latest_submission.id.slice(0, 8).toUpperCase()}`;
  }, [data?.latest_submission]);

  const ventureTitle = data?.startup?.startup_name || data?.founder.full_name || 'Venture';

  if (loading) {
    return (
      <div className="w-full py-8">
        <LoadingState />
      </div>
    );
  }
  if (!user || profile?.role !== 'admin') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="w-full">
        <Link href="/admin/submissions" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
          ← All founders
        </Link>
        <p className="mt-6 text-[#666666]">{loadError ?? 'Loading…'}</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <nav className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#888888]">
        <Link href="/admin/submissions" className="text-[#1E5F8E] hover:underline">
          Ventures
        </Link>
        <span>/</span>
        <span className="text-[#062C4A]">{submissionRef}</span>
      </nav>

      <div className="mt-6 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">{ventureTitle}</h1>
          <p className="mt-1 text-sm text-[#666666]">{data.founder.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="vf-btn-outline px-4 py-2 text-sm"
            onClick={() => window.print()}
          >
            Export PDF
          </button>
          <a href="#schedule-meeting" className="vf-btn-primary px-4 py-2 text-sm">
            Schedule meeting
          </a>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm lg:col-span-4">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#062C4A] to-[#1E5F8E] text-xl font-bold text-[#F2D016]">
              {(data.founder.full_name?.[0] ?? data.founder.email?.[0] ?? '?').toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-[#062C4A]">{data.founder.full_name || 'Founder'}</p>
              <p className="text-sm text-[#666666]">Founder</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {data.founder.degree_level && (
                  <span className="rounded-full bg-[#eef1f5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#555555]">
                    {data.founder.degree_level}
                  </span>
                )}
                {data.founder.faculty && (
                  <span className="rounded-full bg-[#eef1f5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#555555]">
                    {data.founder.faculty}
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm text-[#555555]">{data.founder.email}</p>
              {data.founder.program && <p className="text-sm text-[#888888]">Program: {data.founder.program}</p>}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm lg:col-span-8">
          {data.stage && (
            <div className="mb-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#062C4A] ring-1 ring-[#c5dcef]">
                {stageLabel(data.stage.stage)} stage
              </span>
              {data.stage.inferred_industry && (
                <span className="rounded-full bg-[#f4f6f9] px-3 py-1 text-xs font-semibold text-[#555555] ring-1 ring-[#e8ecf2]">
                  {data.stage.inferred_industry}
                </span>
              )}
            </div>
          )}
          <p className="text-sm leading-relaxed text-[#444444]">
            {data.startup?.problem_statement ||
              data.stage?.stage_rationale ||
              'No venture description on file. Encourage the founder to complete their startup profile and questionnaire.'}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f8fafc] p-3 ring-1 ring-[#e8ecf2]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Assessment score</p>
              <p className="mt-1 text-lg font-bold text-[#062C4A]">{data.stage?.score ?? '—'}/100</p>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3 ring-1 ring-[#e8ecf2]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Team size</p>
              <p className="mt-1 text-lg font-bold text-[#062C4A]">{data.startup?.team_size ?? '—'}</p>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3 ring-1 ring-[#e8ecf2]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Target</p>
              <p className="mt-1 text-lg font-bold text-[#062C4A]">{data.startup?.target_customer ?? '—'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl bg-gradient-to-br from-[#062C4A] to-[#0F4C75] p-5 text-white shadow-md lg:col-span-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/75">Score</p>
          <p className="mt-2 text-4xl font-bold tabular-nums text-[#F2D016]">
            {data.stage?.score ?? '—'} <span className="text-lg font-semibold text-white/80">/ 100</span>
          </p>
          <p className="mt-3 text-sm leading-snug text-white/85">
            {data.stage?.stage_rationale?.slice(0, 220) || 'Stage and rationale appear after questionnaire submission.'}
          </p>
          <div className="mt-4 space-y-2">
            <div>
              <div className="flex justify-between text-[10px] font-bold uppercase text-white/70">
                <span>Technical viability</span>
                <span>{data.stage?.score != null ? `${Math.min(100, data.stage.score + 8)}%` : '—'}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#F2D016]"
                  style={{ width: data.stage?.score != null ? `${Math.min(100, data.stage.score + 8)}%` : '0%' }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-bold uppercase text-white/70">
                <span>Market readiness</span>
                <span>{data.stage?.score != null ? `${Math.max(0, data.stage.score - 6)}%` : '—'}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#1E5F8E]"
                  style={{ width: data.stage?.score != null ? `${Math.max(0, data.stage.score - 6)}%` : '0%' }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm lg:col-span-4">
          <h2 className="text-sm font-bold text-[#062C4A]">Meetings</h2>
          <ul className="mt-3 max-h-64 space-y-3 overflow-y-auto">
            {data.meetings.length === 0 ? (
              <li className="text-sm text-[#888888]">No meetings scheduled.</li>
            ) : (
              data.meetings.map((m) => {
                const d = new Date(m.scheduled_at);
                return (
                  <li key={m.id} className="flex gap-3 rounded-xl border border-[#eef1f5] bg-[#fafbfc] p-3">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-[#062C4A] text-center text-[10px] font-bold uppercase leading-tight text-[#F2D016]">
                      {d.toLocaleString('en', { month: 'short' })}
                      <span className="text-sm">{d.getDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#062C4A]">Session</p>
                      <p className="text-xs text-[#666666]">
                        {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {m.meeting_url ? 'Zoom' : 'TBD'}
                      </p>
                      <p className="text-[10px] font-semibold uppercase text-[#888888]">{m.status}</p>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
          <a
            href="#schedule-meeting"
            className="mt-4 flex w-full items-center justify-center rounded-xl border-2 border-dashed border-[#d0d7e0] py-3 text-sm font-semibold text-[#1E5F8E] hover:bg-[#f8fafc]"
          >
            + Add new session
          </a>
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm lg:col-span-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#062C4A]">
            <span aria-hidden>✦</span> AI notes
          </h2>
          <ul className="mt-3 space-y-2">
            {(data.ai_insights?.length ? data.ai_insights : ['No AI summary yet — complete assessment for insights.']).map(
              (line, i) => (
                <li
                  key={i}
                  className={`border-l-4 pl-3 text-sm leading-relaxed text-[#444444] ${
                    i % 3 === 0 ? 'border-emerald-500' : i % 3 === 1 ? 'border-[#F2D016]' : 'border-[#1E5F8E]'
                  }`}
                >
                  {line}
                </li>
              )
            )}
          </ul>
        </div>
      </div>

      <section className="mt-6 rounded-2xl border border-[#e8ecf2] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-[#e8ecf2] px-5 py-3">
          <h2 className="text-sm font-bold text-[#062C4A]">Shared documents & evidence</h2>
          <span className="text-xs font-semibold text-[#1E5F8E]">View all tasks below</span>
        </div>
        <div className="overflow-x-auto p-2">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wide text-[#888888]">
                <th className="px-3 py-2">Task</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Files</th>
              </tr>
            </thead>
            <tbody>
              {data.tasks.flatMap((block) =>
                block.evidence.length
                  ? block.evidence.map((ev) => (
                      <tr key={ev.id} className="border-t border-[#f0f2f5]">
                        <td className="px-3 py-2 font-medium text-[#062C4A]">{block.display_title}</td>
                        <td className="px-3 py-2">{statusLabel[block.task.status] ?? block.task.status}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => openEvidenceFile(ev.id)}
                            className="font-semibold text-[#1E5F8E] hover:underline"
                          >
                            {ev.file_name ?? 'File'}
                          </button>
                          <span className="ml-2 text-xs text-[#888888]">
                            {new Date(ev.created_at).toLocaleDateString()}
                          </span>
                        </td>
                      </tr>
                    ))
                  : [
                      <tr key={block.task.id} className="border-t border-[#f0f2f5]">
                        <td className="px-3 py-2 font-medium text-[#062C4A]">{block.display_title}</td>
                        <td className="px-3 py-2">{statusLabel[block.task.status] ?? block.task.status}</td>
                        <td className="px-3 py-2 text-[#aaaaaa]">—</td>
                      </tr>,
                    ]
              )}
            </tbody>
          </table>
          {data.tasks.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-[#888888]">No checklist tasks yet.</p>
          )}
        </div>
      </section>

      <h2 className="mb-4 mt-10 text-lg font-bold text-[#062C4A]">Checklist & admin feedback</h2>
      {data.tasks.length === 0 ? (
        <p className="text-sm text-[#666666]">No active checklist tasks yet.</p>
      ) : (
        <div className="space-y-6">
          {data.tasks.map((block) => (
            <article key={block.task.id} className="vf-card overflow-hidden p-0" id={`task-${block.task.id}`}>
              <div className="border-b border-[#e8ecf2] bg-[#f8fafc] px-4 py-3">
                <h3 className="text-base font-semibold text-[#062C4A]">{block.display_title}</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-xs font-semibold text-[#1E5F8E] ring-1 ring-[#1E5F8E]/15">
                    {statusLabel[block.task.status] ?? block.task.status}
                  </span>
                  {block.template?.stage && (
                    <span className="rounded-full bg-white px-3 py-1 text-xs capitalize text-[#062C4A] ring-1 ring-[#e0e4ea]">
                      {block.template.stage.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-4 p-4">
                {block.template?.description && (
                  <p className="text-sm text-[#555555]">{block.template.description}</p>
                )}
                {block.task.personalized_description && (
                  <p className="text-sm text-[#555555]">{block.task.personalized_description}</p>
                )}

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1E5F8E]">Evidence</h4>
                  {block.evidence.length === 0 ? (
                    <p className="mt-2 text-sm text-[#666666]">No files.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[#f0f2f5] rounded-xl border border-[#e8ecf2]">
                      {block.evidence.map((ev) => (
                        <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                          <span className="text-sm font-medium text-[#062C4A]">{ev.file_name ?? 'File'}</span>
                          <button
                            type="button"
                            onClick={() => openEvidenceFile(ev.id)}
                            className="text-xs font-semibold text-[#1E5F8E] hover:underline"
                          >
                            Open
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {block.task.consultant_feedback && (
                  <div className="rounded-xl bg-[#fafbfc] p-3 text-sm text-[#333333]">{block.task.consultant_feedback}</div>
                )}

                <form onSubmit={(e) => saveFeedback(block.task.id, e)} className="space-y-2">
                  <label className="text-xs font-semibold uppercase text-[#1E5F8E]">Admin feedback</label>
                  <textarea
                    value={feedbackByTask[block.task.id] ?? ''}
                    onChange={(e) => setFeedbackByTask((prev) => ({ ...prev, [block.task.id]: e.target.value }))}
                    rows={4}
                    className="vf-input min-h-[100px] resize-y"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={savingTaskId === block.task.id}
                      className="vf-btn-primary px-4 py-2 text-sm disabled:opacity-60"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => sendFeedback(block.task.id)}
                      disabled={savingTaskId === block.task.id || !(feedbackByTask[block.task.id] ?? '').trim()}
                      className="vf-btn-outline px-4 py-2 text-sm disabled:opacity-50"
                    >
                      Send to founder
                    </button>
                  </div>
                </form>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="mt-8 rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-[#062C4A]">All meetings</h2>
        <ul className="mt-4 space-y-3">
          {data.meetings.map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-2 rounded-xl border border-[#e8ecf2] bg-[#fafbfc] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium text-[#062C4A]">{new Date(m.scheduled_at).toLocaleString()}</p>
                <p className="text-xs text-[#666666]">
                  {m.duration_minutes} min · {m.status}
                </p>
                {m.meeting_url && (
                  <a href={m.meeting_url} className="text-sm font-semibold text-[#1E5F8E] hover:underline" target="_blank" rel="noreferrer">
                    Join
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                {m.status === 'scheduled' && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateMeetingStatus(m.id, 'completed')}
                      className="rounded-lg border border-[#e8ecf2] bg-white px-3 py-1.5 text-xs font-semibold text-[#062C4A]"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => updateMeetingStatus(m.id, 'cancelled')}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={scheduleMeeting} className="mt-6 space-y-3 border-t border-[#e8ecf2] pt-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="vf-label" htmlFor="meet-at">
                Date & time
              </label>
              <input
                id="meet-at"
                type="datetime-local"
                value={meetAt}
                onChange={(e) => setMeetAt(e.target.value)}
                className="vf-input mt-1"
                required
              />
            </div>
            <div>
              <label className="vf-label" htmlFor="dur">
                Duration (min)
              </label>
              <input
                id="dur"
                type="number"
                min={15}
                step={15}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="vf-input mt-1"
              />
            </div>
          </div>
          {taskOptions.length > 0 && (
            <div>
              <label className="vf-label" htmlFor="meet-task">
                Related task
              </label>
              <select
                id="meet-task"
                value={meetTaskId}
                onChange={(e) => setMeetTaskId(e.target.value)}
                className="vf-input mt-1"
              >
                <option value="">General</option>
                {taskOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="vf-label" htmlFor="meet-url">
              URL
            </label>
            <input id="meet-url" value={meetUrl} onChange={(e) => setMeetUrl(e.target.value)} className="vf-input mt-1" />
          </div>
          <div>
            <label className="vf-label" htmlFor="meet-notes">
              Notes
            </label>
            <textarea id="meet-notes" value={meetNotes} onChange={(e) => setMeetNotes(e.target.value)} rows={2} className="vf-input mt-1" />
          </div>
          <button type="submit" disabled={scheduling} className="vf-btn-primary text-sm">
            {scheduling ? 'Scheduling…' : 'Schedule meeting'}
          </button>
        </form>
      </section>

      <Link href="/admin/submissions" className="mt-10 inline-block text-sm font-semibold text-[#1E5F8E] hover:underline">
        ← All founders
      </Link>
    </div>
  );
}

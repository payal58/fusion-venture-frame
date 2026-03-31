'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type SubmissionRow = {
  user_id: string;
  active_task_count: number;
  tasks_with_admin_feedback: number;
  last_activity_at: string | null;
  founder_email?: string | null;
  founder_name?: string | null;
};

type MeetingRow = {
  id: string;
  status: string;
  scheduled_at: string;
};

export default function AdminHomePage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const [subRes, meetRes] = await Promise.all([
      fetch('/api/admin/submissions', { headers: authHeaders(token) }),
      fetch('/api/admin/meetings', { headers: authHeaders(token) }),
    ]);
    if (subRes.ok) {
      const data = await subRes.json();
      setSubmissions(Array.isArray(data) ? data : []);
    }
    if (meetRes.ok) {
      const data = await meetRes.json();
      setMeetings(Array.isArray(data) ? data : []);
    }
    setLoadingData(false);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'admin') return;
    load();
  }, [user, profile?.role, load]);

  const summary = useMemo(() => {
    const now = Date.now();
    const upcoming = meetings.filter((m) => m.status === 'scheduled' && new Date(m.scheduled_at).getTime() >= now);
    const needsFeedback = submissions.filter((s) => s.tasks_with_admin_feedback < s.active_task_count);
    const totalActiveTasks = submissions.reduce((n, s) => n + (s.active_task_count ?? 0), 0);
    return {
      founderCount: submissions.length,
      totalActiveTasks,
      needsFeedback: needsFeedback.length,
      upcomingMeetings: upcoming.length,
      queue: needsFeedback.slice(0, 6),
    };
  }, [meetings, submissions]);

  if (loading) {
    return (
      <div className="w-full py-4">
        <LoadingState label="Loading…" />
      </div>
    );
  }
  if (!user || profile?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="vf-card p-8 text-center">
          <p className="text-[#666666]">Access denied. Admin only.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef]">
              Admin portal
            </span>
            <span className="text-xs font-semibold text-[#888888]">Operations</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Portal overview</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#666666]">
            Track founder activity, pending feedback, and upcoming meetings in one place.
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:justify-end lg:pt-2">
          <Link href="/admin/submissions" className="vf-btn-primary px-5 py-2 text-sm">
            Review submissions →
          </Link>
          <Link href="/admin/insights" className="vf-btn-outline px-5 py-2 text-sm">
            Insights
          </Link>
        </div>
      </div>

      {loadingData ? (
        <LoadingState label="Loading admin metrics…" className="min-h-[20vh] py-8" />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { t: 'Founders in review', v: summary.founderCount, c: 'from-[#062C4A] to-[#0F4C75]' },
              { t: 'Active checklist tasks', v: summary.totalActiveTasks, c: 'from-[#1E5F8E] to-[#0F4C75]' },
              { t: 'Need feedback', v: summary.needsFeedback, c: 'from-[#0F4C75] to-[#1E5F8E]' },
              { t: 'Upcoming meetings', v: summary.upcomingMeetings, c: 'from-[#062C4A] to-[#1E5F8E]' },
            ].map((card) => (
              <div
                key={card.t}
                className={`relative overflow-hidden rounded-2xl border border-[#0a3b5c]/15 bg-gradient-to-br ${card.c} p-5 text-white shadow-lg`}
              >
                <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#F2D016]/15 blur-2xl" />
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">{card.t}</p>
                <p className="mt-3 text-3xl font-bold tabular-nums text-[#F2D016]">{card.v}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Review queue</h2>
                <Link href="/admin/submissions" className="text-xs font-bold text-[#1E5F8E] hover:underline">
                  View all
                </Link>
              </div>
              <div className="space-y-2">
                {summary.queue.length === 0 ? (
                  <div className="vf-card rounded-2xl p-6 text-center text-sm text-[#888888]">
                    No founders waiting on feedback right now.
                  </div>
                ) : (
                  summary.queue.map((s) => (
                    <Link
                      key={s.user_id}
                      href={`/admin/submissions/${s.user_id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm transition-colors hover:border-[#1E5F8E]/30 hover:bg-[#fafbfc]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#062C4A]">
                          {s.founder_name || s.founder_email || 'Founder'}
                        </p>
                        <p className="truncate text-xs text-[#888888]">{s.founder_email}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-bold text-[#F2D016]">
                          {s.tasks_with_admin_feedback}/{s.active_task_count}
                        </p>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#888888]">feedback</p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="vf-card p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#888888]">Shortcuts</p>
                <ul className="mt-3 space-y-2 text-sm font-semibold text-[#062C4A]">
                  <li>
                    <Link className="block rounded-lg px-2 py-2 hover:bg-[#f4f6f9]" href="/admin/questionnaire">
                      Questionnaire →
                    </Link>
                  </li>
                  <li>
                    <Link className="block rounded-lg px-2 py-2 hover:bg-[#f4f6f9]" href="/admin/resources">
                      Resources →
                    </Link>
                  </li>
                  <li>
                    <Link className="block rounded-lg px-2 py-2 hover:bg-[#f4f6f9]" href="/admin/insights">
                      Insights →
                    </Link>
                  </li>
                </ul>
              </div>
              <Link href="/admin/submissions" className="vf-card-interactive block p-5">
                <p className="text-sm font-semibold text-[#062C4A]">Founder pipeline</p>
                <p className="mt-1 text-sm text-[#666666]">Open submissions, evidence, and meeting notes.</p>
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type FounderRow = {
  user_id: string;
  founder_email: string | null;
  founder_name: string | null;
  active_task_count: number;
  last_activity_at: string | null;
  tasks_with_admin_feedback: number;
};

const STALE_DAYS = 90;

function isArchivedRow(r: FounderRow): boolean {
  if (!r.last_activity_at) return false;
  const ms = Date.now() - new Date(r.last_activity_at).getTime();
  return ms > STALE_DAYS * 86400000;
}

export default function AdminSubmissionsPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [rows, setRows] = useState<FounderRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listTab, setListTab] = useState<'active' | 'archived'>('active');

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/admin/submissions', { headers: authHeaders(token) });
    if (res.ok) {
      const data = await res.json();
      setRows(Array.isArray(data) ? data : []);
    }
    setLoadingList(false);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'admin') return;
    load();
  }, [user, profile?.role, load]);

  const { activeRows, archivedRows } = useMemo(() => {
    const archived: FounderRow[] = [];
    const active: FounderRow[] = [];
    for (const r of rows) {
      if (isArchivedRow(r)) archived.push(r);
      else active.push(r);
    }
    return { activeRows: active, archivedRows: archived };
  }, [rows]);

  const displayRows = listTab === 'active' ? activeRows : archivedRows;

  const metrics = useMemo(() => {
    const needFeedback = rows.filter(
      (r) => r.active_task_count > 0 && r.tasks_with_admin_feedback < r.active_task_count
    ).length;
    const totalTasks = rows.reduce((n, r) => n + (r.active_task_count ?? 0), 0);
    return {
      founders: rows.length,
      needFeedback,
      totalTasks,
      archived: archivedRows.length,
    };
  }, [rows, archivedRows.length]);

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
              Admin
            </span>
            <span className="text-xs font-semibold text-[#888888]">Pipeline</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Founders & submissions</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#666666]">
            One row per founder. Open a profile to review evidence, leave feedback, and coordinate next steps.
          </p>
        </div>
      </div>

      {loadingList ? (
        <LoadingState label="Loading founders…" className="min-h-[20vh] py-8" />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Total founders', value: metrics.founders },
              { label: 'Need feedback', value: metrics.needFeedback },
              { label: 'Active checklist tasks', value: metrics.totalTasks },
              { label: 'Inactive (90d+)', value: metrics.archived },
            ].map((s) => (
              <div
                key={s.label}
                className="relative overflow-hidden rounded-2xl border border-[#0a3b5c]/12 bg-gradient-to-br from-[#062C4A] to-[#0F4C75] p-5 text-white shadow-lg"
              >
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[#F2D016]/12 blur-2xl" />
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/75">{s.label}</p>
                <p className="mt-3 text-3xl font-bold tabular-nums text-[#F2D016]">{s.value}</p>
              </div>
            ))}
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-[#eef1f5] p-1 ring-1 ring-[#e8ecf2]">
              <button
                type="button"
                onClick={() => setListTab('active')}
                className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide ${
                  listTab === 'active' ? 'bg-white text-[#062C4A] shadow-sm' : 'text-[#666666] hover:text-[#062C4A]'
                }`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setListTab('archived')}
                className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide ${
                  listTab === 'archived' ? 'bg-white text-[#062C4A] shadow-sm' : 'text-[#666666] hover:text-[#062C4A]'
                }`}
              >
                Inactive
              </button>
            </div>
            <p className="text-xs text-[#888888]">
              Inactive = no checklist activity in {STALE_DAYS}+ days (review-only queue).
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#e8ecf2] bg-white shadow-[0_8px_30px_rgba(6,44,74,0.06)]">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#e8ecf2] bg-[#f8fafc] text-[11px] font-bold uppercase tracking-[0.08em] text-[#666666]">
                  <th className="px-5 py-3.5">Founder</th>
                  <th className="px-5 py-3.5">Active tasks</th>
                  <th className="px-5 py-3.5">Feedback</th>
                  <th className="px-5 py-3.5">Last activity</th>
                  <th className="w-32 px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map((r) => (
                  <tr key={r.user_id} className="border-b border-[#f0f2f5] transition-colors hover:bg-[#fafbfc]">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#062C4A]">{r.founder_name || '—'}</p>
                      <p className="text-xs text-[#888888]">{r.founder_email}</p>
                    </td>
                    <td className="tabular-nums px-5 py-4 font-medium text-[#333333]">{r.active_task_count}</td>
                    <td className="px-5 py-4">
                      {r.tasks_with_admin_feedback > 0 ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-100">
                          {r.tasks_with_admin_feedback} / {r.active_task_count}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-[#aaaaaa]">Pending</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-[#666666]">
                      {r.last_activity_at ? new Date(r.last_activity_at).toLocaleString() : '—'}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/admin/submissions/${r.user_id}`}
                        className="inline-flex rounded-lg bg-[#062C4A] px-3 py-1.5 text-xs font-bold text-[#F2D016] shadow-sm hover:bg-[#0a3d66]"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {displayRows.length === 0 && (
              <p className="px-5 py-14 text-center text-sm text-[#888888]">
                {listTab === 'active'
                  ? 'No active founders in this view yet.'
                  : `No founders with ${STALE_DAYS}+ days of inactivity.`}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

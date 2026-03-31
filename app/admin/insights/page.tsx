'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

export default function AdminInsightsPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/admin/insights', { headers: authHeaders(token) });
    const json = await res.json().catch(() => null);
    setData(json);
    setLoadingData(false);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'admin') return;
    load();
  }, [user, profile?.role, load]);

  if (loading) return <LoadingState label="Loading…" />;
  if (!user || profile?.role !== 'admin') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied. Admin only.</p>
      </div>
    );
  }

  const funnel = (data?.funnel ?? {}) as Record<string, unknown>;
  const engagement = (data?.engagement ?? {}) as Record<string, unknown>;
  const feature = (data?.feature_usage ?? {}) as Record<string, unknown>;
  const risk = (data?.risk ?? {}) as Record<string, unknown>;
  const seg = (data?.segmentation ?? {}) as Record<string, unknown>;

  return (
    <div className="w-full space-y-10">
      <div className="border-b border-[#e8ecf2] pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef]">
            Admin
          </span>
          <span className="text-xs font-semibold text-[#888888]">Analytics</span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Insights & conversion</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#666666]">
          Funnel, engagement proxies, feature usage from page analytics, segmentation, and risk signals. Apply migration
          016 and keep client analytics enabled for richer charts over time.
        </p>
      </div>

      {loadingData ? (
        <LoadingState label="Loading insights…" className="min-h-[20vh] py-8" />
      ) : (
        <>
          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Funnel & conversion</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Founders', v: funnel.founders },
                { label: 'Questionnaire completed (users)', v: funnel.questionnaire_completed_users },
                { label: 'Completion rate %', v: funnel.questionnaire_completion_rate_pct },
                { label: 'Draft in progress', v: funnel.draft_in_progress_users },
                { label: 'Never submitted', v: funnel.users_never_submitted_questionnaire },
                { label: 'Checklist completion %', v: funnel.checklist_completion_rate_pct },
                { label: 'Task approval rate %', v: funnel.task_approval_rate_pct },
              ].map((row) => (
                <div key={row.label} className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">{row.label}</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-[#062C4A]">{String(row.v ?? '—')}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-[#e8ecf2] bg-[#fafbfc] p-4">
              <p className="text-[10px] font-bold uppercase text-[#888888]">Stage distribution</p>
              <pre className="mt-2 overflow-x-auto text-xs text-[#333333]">
                {JSON.stringify(funnel.stage_distribution ?? {}, null, 2)}
              </pre>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Engagement & activity</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { label: 'DAU (30d window)', v: engagement.dau },
                { label: 'WAU', v: engagement.wau },
                { label: 'MAU', v: engagement.mau },
              ].map((row) => (
                <div key={row.label} className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">{row.label}</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-[#062C4A]">{String(row.v ?? '—')}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-[#888888]">{String(engagement.note ?? '')}</p>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Feature usage</h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <p className="text-[10px] font-bold uppercase text-[#888888]">Top paths (30d)</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {((feature.top_paths as { path: string; count: number }[]) ?? []).map((p) => (
                    <li key={p.path} className="flex justify-between gap-2">
                      <span className="truncate font-medium text-[#062C4A]">{p.path}</span>
                      <span className="tabular-nums text-[#666666]">{p.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <p className="text-[10px] font-bold uppercase text-[#888888]">Task status</p>
                <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(feature.task_status_breakdown ?? {}, null, 2)}</pre>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Segmentation</h2>
            <div className="mt-4 rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
              <p className="text-[10px] font-bold uppercase text-[#888888]">Faculty (founders with faculty set)</p>
              <pre className="mt-2 text-xs">{JSON.stringify(seg.faculty_counts ?? {}, null, 2)}</pre>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Drop-off & risk</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-[10px] font-bold uppercase text-amber-900">Stale task updates</p>
                <p className="mt-2 text-2xl font-bold text-amber-950">{String(risk.inactive_task_updates_14d ?? '—')}</p>
              </div>
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                <p className="text-[10px] font-bold uppercase text-red-900">No questionnaire submission</p>
                <p className="mt-2 text-2xl font-bold text-red-950">{String(risk.users_without_submission ?? '—')}</p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Resources</h2>
            <p className="mt-2 text-sm text-[#666666]">{(data?.resources as { message?: string })?.message}</p>
          </section>
        </>
      )}
    </div>
  );
}

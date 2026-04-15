'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type Kpis = {
  total_founders?: number;
  active_users?: number;
  completion_rate_pct?: number;
  ai_usage_today?: number;
};

type InsightsResponse = {
  kpis?: Kpis;
  funnel?: Record<string, unknown>;
  task_completion?: { window_days?: number; by_day?: Array<{ day: string; submitted: number; approved: number }> };
  ai?: { usage_today?: number; failures_today?: number; by_day_7d?: Array<{ day: string; total: number; failed: number }> };
  reviews?: { pending_reviews_count?: number; pending_reviews?: Array<any> };
  needs_attention?: Array<{ key: string; label: string; count: number; severity: string }>;
  engagement?: Record<string, unknown>;
  feature_usage?: Record<string, unknown>;
  risk?: Record<string, unknown>;
  segmentation?: Record<string, unknown>;
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-[#062C4A]">{value}</p>
    </div>
  );
}

function MiniBars({
  rows,
  aKey,
  bKey,
  aLabel,
  bLabel,
}: {
  rows: Array<{ day: string; [k: string]: any }>;
  aKey: string;
  bKey: string;
  aLabel: string;
  bLabel: string;
}) {
  const max = Math.max(
    1,
    ...rows.map((r) => Math.max(Number(r[aKey] ?? 0), Number(r[bKey] ?? 0))).filter((n) => Number.isFinite(n))
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-[#888888]">
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1E5F8E]" />
            {aLabel}
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F2D016]" />
            {bLabel}
          </span>
        </div>
        <p className="text-xs text-[#888888]">Last {rows.length} days</p>
      </div>
      <div className="grid gap-2">
        {rows.slice(-14).map((r) => {
          const a = Number(r[aKey] ?? 0);
          const b = Number(r[bKey] ?? 0);
          const aPct = Math.round((a / max) * 100);
          const bPct = Math.round((b / max) * 100);
          return (
            <div key={r.day} className="grid grid-cols-[88px_1fr] items-center gap-3">
              <div className="text-[11px] font-semibold tabular-nums text-[#666666]">{r.day.slice(5)}</div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#eef2f7]">
                  <div className="h-2 rounded-full bg-[#1E5F8E]" style={{ width: `${aPct}%` }} />
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#fff7cc]">
                  <div className="h-2 rounded-full bg-[#F2D016]" style={{ width: `${bPct}%` }} />
                </div>
                <div className="w-[78px] text-right text-[11px] font-semibold tabular-nums text-[#666666]">
                  {a}/{b}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminInsightsPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [data, setData] = useState<InsightsResponse | null>(null);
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

  const kpis = (data?.kpis ?? {}) as Kpis;
  const funnel = (data?.funnel ?? {}) as Record<string, any>;
  const taskCompletion = (data?.task_completion ?? {}) as any;
  const ai = (data?.ai ?? {}) as any;
  const reviews = (data?.reviews ?? {}) as any;
  const needsAttention = (data?.needs_attention ?? []) as Array<{ key: string; label: string; count: number; severity: string }>;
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
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Analytics</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#666666]">
          KPI snapshot, signup → submit funnel, stage distribution, task completion momentum, and AI reliability. (Best results
          once client analytics + AI jobs migrations are applied.)
        </p>
      </div>

      {loadingData ? (
        <LoadingState label="Loading insights…" className="min-h-[20vh] py-8" />
      ) : (
        <>
          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">KPIs</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total founders" value={String(kpis.total_founders ?? '—')} />
              <StatCard label="Active users (DAU)" value={String(kpis.active_users ?? '—')} />
              <StatCard label="Completion rate %" value={String(kpis.completion_rate_pct ?? '—')} />
              <StatCard label="AI usage today" value={String(kpis.ai_usage_today ?? '—')} />
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Funnel & stage distribution</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Signup (founders)', v: funnel.signup_to_submit?.signups_total ?? funnel.founders },
                { label: 'Submitted (users)', v: funnel.signup_to_submit?.submitted_users_total ?? funnel.questionnaire_completed_users },
                { label: 'Conversion %', v: funnel.signup_to_submit?.conversion_rate_pct ?? funnel.questionnaire_completion_rate_pct },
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
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Task completion graph</h2>
            <div className="mt-4 rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
              <MiniBars
                rows={Array.isArray(taskCompletion.by_day) ? taskCompletion.by_day : []}
                aKey="submitted"
                bKey="approved"
                aLabel="Submitted"
                bLabel="Approved"
              />
              <p className="mt-3 text-xs text-[#888888]">
                Using task `updated_at` over a {String(taskCompletion.window_days ?? '—')}-day window.
              </p>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">AI usage + failures</h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <StatCard label="AI usage today" value={String(ai.usage_today ?? '—')} />
                  <StatCard label="AI failures today" value={String(ai.failures_today ?? '—')} />
                </div>
              </div>
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Last 7 days</p>
                <div className="mt-3">
                  <MiniBars
                    rows={Array.isArray(ai.by_day_7d) ? ai.by_day_7d : []}
                    aKey="total"
                    bKey="failed"
                    aLabel="Total"
                    bLabel="Failed"
                  />
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Pending reviews</h2>
            <div className="mt-4 rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#062C4A]">
                  {String(reviews.pending_reviews_count ?? '—')} pending
                </p>
                <p className="text-xs text-[#888888]">Tasks in “submitted” state</p>
              </div>
              <div className="mt-3 space-y-2">
                {Array.isArray(reviews.pending_reviews) && reviews.pending_reviews.length > 0 ? (
                  reviews.pending_reviews.slice(0, 10).map((r: any) => (
                    <div
                      key={`${r.user_id}-${r.task_id ?? ''}-${r.updated_at ?? ''}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#eef2f7] bg-[#fafbfc] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#062C4A]">
                          {r.founder_name || r.founder_email || 'Founder'}
                        </p>
                        <p className="truncate text-xs text-[#888888]">{r.founder_email}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold tabular-nums text-[#666666]">
                          {r.updated_at ? new Date(r.updated_at).toLocaleDateString() : '—'}
                        </p>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">last update</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-[#eef2f7] bg-[#fafbfc] p-4 text-sm text-[#888888]">
                    No pending reviews right now.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Needs attention</h2>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Summary</p>
                <div className="mt-3 space-y-2">
                  {needsAttention.map((x) => {
                    const tone =
                      x.severity === 'high'
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : x.severity === 'medium'
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : 'border-[#eef2f7] bg-[#fafbfc] text-[#666666]';
                    return (
                      <div key={x.key} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${tone}`}>
                        <p className="text-sm font-semibold">{x.label}</p>
                        <p className="text-sm font-bold tabular-nums">{String(x.count ?? 0)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">Context</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <StatCard label="DAU" value={String((engagement as any).dau ?? '—')} />
                  <StatCard label="WAU" value={String((engagement as any).wau ?? '—')} />
                  <StatCard label="MAU" value={String((engagement as any).mau ?? '—')} />
                  <StatCard label="Users never submitted" value={String(risk.users_without_submission ?? '—')} />
                </div>
                <p className="mt-3 text-xs text-[#888888]">{String((engagement as any).note ?? '')}</p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Feature usage (optional)</h2>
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
                <p className="text-[10px] font-bold uppercase text-[#888888]">Task status breakdown</p>
                <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(feature.task_status_breakdown ?? {}, null, 2)}</pre>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#062C4A]">Segmentation (optional)</h2>
            <div className="mt-4 rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-sm">
              <p className="text-[10px] font-bold uppercase text-[#888888]">Faculty (founders with faculty set)</p>
              <pre className="mt-2 text-xs">{JSON.stringify(seg.faculty_counts ?? {}, null, 2)}</pre>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

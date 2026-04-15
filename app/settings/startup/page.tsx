'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { formatApiError } from '@/lib/client-api-error';
import { LoadingState } from '@/components/LoadingState';

const TARGETS = [
  { value: '', label: 'Select…' },
  { value: 'B2B', label: 'B2B' },
  { value: 'B2C', label: 'B2C' },
  { value: 'both', label: 'Both' },
];

const STRUCTURE = [
  { value: '', label: 'Select…' },
  { value: 'solo', label: 'Solo founder' },
  { value: 'team', label: 'Team' },
];

const REVENUE = [
  { value: '', label: 'Select…' },
  { value: 'pre_revenue', label: 'Pre-revenue' },
  { value: 'early_revenue', label: 'Early revenue' },
  { value: 'mrr_growing', label: 'MRR / growing' },
  { value: 'profitable', label: 'Profitable' },
];

export default function StartupSettingsPage() {
  const { user, loading, role, getAccessToken } = useAuth();
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const [startupName, setStartupName] = useState('');
  const [industry, setIndustry] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [targetCustomer, setTargetCustomer] = useState('');
  const [teamSize, setTeamSize] = useState<string>('');
  const [founderStructure, setFounderStructure] = useState('');
  const [revenueStatus, setRevenueStatus] = useState('');

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/startup', { headers: authHeaders(token) });
    if (!res.ok) return;
    const d = await res.json();
    setStartupName(d.startup_name ?? '');
    setIndustry(d.industry ?? '');
    setProblemStatement(d.problem_statement ?? '');
    setTargetCustomer(d.target_customer ?? '');
    setTeamSize(d.team_size != null ? String(d.team_size) : '');
    setFounderStructure(d.founder_structure ?? '');
    setRevenueStatus(d.revenue_status ?? '');
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || role !== 'founder') return;
    load();
  }, [user, role, load]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    setSyncMsg(null);
    const token = await getAccessToken();
    const res = await fetch('/api/startup', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        startup_name: startupName.trim() || null,
        industry: industry.trim() || null,
        problem_statement: problemStatement.trim() || null,
        target_customer: targetCustomer || null,
        team_size: teamSize.trim() === '' ? null : Number(teamSize),
        founder_structure: founderStructure || null,
        revenue_status: revenueStatus || null,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j?.error || 'Save failed');
      return;
    }
    setSaved(true);
  };

  const syncAi = async () => {
    setSyncing(true);
    setSyncMsg(null);
    const token = await getAccessToken();
    const res = await fetch('/api/founder/checklist-sync', {
      method: 'POST',
      headers: authHeaders(token),
    });
    const j = await res.json().catch(() => ({}));
    setSyncing(false);
    if (!res.ok) {
      setSyncMsg(formatApiError(j, 'Sync failed.'));
      return;
    }
    setSyncMsg(j?.message || 'Updated.');
  };

  if (loading) return <LoadingState label="Loading…" />;
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  if (role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Startup profile is available to founders only.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-[#062C4A]">Startup / idea</h2>
        <p className="mt-1 text-sm text-[#666666]">
          Optional but recommended. This information is merged with your questionnaire responses and business context for AI
          follow-ups and checklist generation. You can refresh AI tasks after saving.
        </p>
      </div>

      <div className="vf-card space-y-5 p-6">
        <div>
          <label className="vf-label" htmlFor="sn">
            Startup name
          </label>
          <input id="sn" value={startupName} onChange={(e) => setStartupName(e.target.value)} className="vf-input mt-1.5" />
        </div>
        <div>
          <label className="vf-label" htmlFor="ind">
            Industry
          </label>
          <input id="ind" value={industry} onChange={(e) => setIndustry(e.target.value)} className="vf-input mt-1.5" />
        </div>
        <div>
          <label className="vf-label" htmlFor="prob">
            Problem statement
          </label>
          <textarea
            id="prob"
            value={problemStatement}
            onChange={(e) => setProblemStatement(e.target.value)}
            rows={5}
            className="vf-input mt-1.5 min-h-[8rem] resize-y"
            placeholder="What problem are you solving?"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="vf-label" htmlFor="tc">
              Target customer
            </label>
            <select id="tc" value={targetCustomer} onChange={(e) => setTargetCustomer(e.target.value)} className="vf-input mt-1.5">
              {TARGETS.map((t) => (
                <option key={t.value || 'empty'} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="vf-label" htmlFor="ts">
              Team size
            </label>
            <input
              id="ts"
              type="number"
              min={1}
              value={teamSize}
              onChange={(e) => setTeamSize(e.target.value)}
              className="vf-input mt-1.5"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="vf-label" htmlFor="fs">
              Solo or team founder
            </label>
            <select id="fs" value={founderStructure} onChange={(e) => setFounderStructure(e.target.value)} className="vf-input mt-1.5">
              {STRUCTURE.map((t) => (
                <option key={t.value || 'empty'} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="vf-label" htmlFor="rev">
              Revenue status
            </label>
            <select id="rev" value={revenueStatus} onChange={(e) => setRevenueStatus(e.target.value)} className="vf-input mt-1.5">
              {REVENUE.map((t) => (
                <option key={t.value || 'empty'} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-100">
            Saved.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={save} disabled={saving} className="vf-btn-primary px-6 py-2.5 text-sm disabled:opacity-50">
            {saving ? 'Saving…' : 'Save startup profile'}
          </button>
          <button
            type="button"
            onClick={syncAi}
            disabled={syncing}
            className="vf-btn-outline px-6 py-2.5 text-sm disabled:opacity-50"
          >
            {syncing ? 'Syncing…' : 'Refresh AI checklist & roadmap'}
          </button>
        </div>
        {syncMsg && <p className="text-sm text-[#666666]">{syncMsg}</p>}
      </div>
    </div>
  );
}

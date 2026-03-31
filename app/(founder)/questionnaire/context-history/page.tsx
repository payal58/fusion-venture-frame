'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type ContextHistoryEntry = {
  id: string;
  response_set_id: string | null;
  business_plan_text: string | null;
  business_plan_file_name: string | null;
  notes: string | null;
  created_at: string;
};

export default function ContextHistoryCanvasPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [entries, setEntries] = useState<ContextHistoryEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [businessPlanText, setBusinessPlanText] = useState('');
  const [notes, setNotes] = useState('');
  const [loadingCanvas, setLoadingCanvas] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingNewVersion, setSavingNewVersion] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResponseSetId, setActiveResponseSetId] = useState<string | null>(null);

  const selected = useMemo(() => entries.find((e) => e.id === selectedId) ?? null, [entries, selectedId]);

  const refresh = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/questionnaire/context-history?scope=all', {
      headers: authHeaders(token),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Could not load context history.');
      return;
    }
    const data = await res.json();
    const list = Array.isArray(data) ? (data as ContextHistoryEntry[]) : [];
    setEntries(list);
    setSelectedId((prev) => {
      if (prev && list.some((e) => e.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'founder') return;
    (async () => {
      const token = await getAccessToken();
      const headers = authHeaders(token);
      const qRes = await fetch('/api/questionnaires', { headers });
      if (!qRes.ok) return;
      const questionnaires = await qRes.json();
      const q = Array.isArray(questionnaires) ? questionnaires[0] : null;
      if (!q?.id) return;
      const rsRes = await fetch(`/api/questionnaire/response-set?questionnaire_id=${q.id}`, { headers });
      const rs = await rsRes.json();
      if (rs?.id) setActiveResponseSetId(rs.id);
    })();
  }, [user, profile?.role, getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'founder') return;
    setLoadingCanvas(true);
    setError(null);
    refresh()
      .catch(() => null)
      .finally(() => setLoadingCanvas(false));
  }, [user, profile?.role, refresh]);

  useEffect(() => {
    if (!selected) return;
    setBusinessPlanText(selected.business_plan_text ?? '');
    setNotes(selected.notes ?? '');
  }, [selected]);

  const onSelect = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    setSelectedId(id);
    setBusinessPlanText(entry?.business_plan_text ?? '');
    setNotes(entry?.notes ?? '');
  };

  const saveEdits = async () => {
    if (!selectedId) return;
    setSaving(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch('/api/questionnaire/context-history', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        context_history_id: selectedId,
        business_plan_text: businessPlanText,
        notes,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Could not save.');
      return;
    }
    await refresh();
  };

  const saveAsNewVersion = async () => {
    if (!activeResponseSetId) {
      setError('Open the assessment once to create a response set, then you can save new versions here.');
      return;
    }
    setSavingNewVersion(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch('/api/questionnaire/context-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        response_set_id: activeResponseSetId,
        business_plan_text: businessPlanText,
        notes,
        business_plan_file_name: selected?.business_plan_file_name ?? null,
      }),
    });
    setSavingNewVersion(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Could not save new version.');
      return;
    }
    const row = await res.json().catch(() => null);
    await refresh();
    if (row?.id) {
      setSelectedId(row.id);
    }
  };

  const deleteSelected = async () => {
    if (!selectedId) return;
    const ok = window.confirm('Delete this snapshot permanently? This cannot be undone.');
    if (!ok) return;
    setDeleting(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch(`/api/questionnaire/context-history?id=${encodeURIComponent(selectedId)}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    setDeleting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Could not delete snapshot.');
      return;
    }
    setSelectedId(null);
    await refresh();
  };

  if (loading || !user) {
    return (
      <div className="w-full py-4">
        <LoadingState />
      </div>
    );
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="vf-card p-8 text-center">
          <p className="text-[#666666]">Access denied.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/questionnaire" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
          ← Questionnaire
        </Link>
        <Link href="/questionnaire/assessment" className="text-sm font-semibold text-[#F2D016] hover:underline">
          Open assessment →
        </Link>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#0a3b5c]/25 bg-gradient-to-br from-[#062C4A] via-[#0b3555] to-[#1E5F8E] p-6 text-white shadow-xl md:p-8">
        <div
          className="pointer-events-none absolute -right-16 top-0 h-48 w-48 rounded-full bg-[#F2D016]/15 blur-3xl"
          aria-hidden
        />
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F2D016]/95">Business context canvas</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">Saved context history</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/88">
          Every time you save a snapshot from the assessment, a new version is kept here. Browse older versions, edit
          notes, or save a new version from the editor without losing the past.
        </p>
      </div>

      {loadingCanvas ? (
        <div className="mt-8">
          <LoadingState label="Loading snapshots…" />
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#666666]">
              <span className="font-semibold text-[#062C4A]">{entries.length}</span> saved version
              {entries.length === 1 ? '' : 's'}
            </p>
            {!activeResponseSetId && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-100">
                Start the assessment once to enable “Save as new version”
              </span>
            )}
          </div>

          <div className="mt-4 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="vf-card-interactive h-full p-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Versions</h2>
                <p className="mt-1 text-sm text-[#666666]">Newest first — click to preview.</p>
                {entries.length === 0 ? (
                  <p className="mt-6 text-sm text-[#666666]">
                    No snapshots yet.{' '}
                    <Link href="/questionnaire/assessment" className="font-semibold text-[#1E5F8E] hover:underline">
                      Save business context
                    </Link>{' '}
                    from the assessment.
                  </p>
                ) : (
                  <div className="mt-4 max-h-[min(70vh,28rem)] space-y-2 overflow-auto pr-1">
                    {entries.map((e) => {
                      const active = e.id === selectedId;
                      return (
                        <button
                          type="button"
                          key={e.id}
                          onClick={() => onSelect(e.id)}
                          className={`w-full rounded-xl border px-3 py-3 text-left transition ${
                            active
                              ? 'border-[#F2D016] bg-[#fffef5] shadow-md ring-1 ring-[#F2D016]/40'
                              : 'border-[#e8ecf2] bg-white hover:bg-[#f8fafc]'
                          }`}
                        >
                          <p className="text-xs font-medium text-[#888888]">
                            {new Date(e.created_at).toLocaleString()}
                          </p>
                          {e.business_plan_file_name && (
                            <p className="mt-1 text-xs font-semibold text-[#1E5F8E]">File: {e.business_plan_file_name}</p>
                          )}
                          <p className="mt-2 line-clamp-2 text-sm text-[#444444]">
                            {e.business_plan_text?.trim() ? e.business_plan_text : 'No text in this version.'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="vf-card-interactive p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#062C4A]">Editor</h2>
                    <p className="mt-1 text-sm text-[#666666]">
                      Update this version in place, or save as a new version to keep the old row unchanged.
                    </p>
                  </div>
                  {selected ? (
                    <span className="rounded-full bg-[#f4f6f9] px-3 py-1 text-xs font-semibold text-[#666666] ring-1 ring-[#e8ecf2]">
                      {new Date(selected.created_at).toLocaleString()}
                    </span>
                  ) : null}
                </div>

                {selected ? (
                  <div className="space-y-4">
                    <div>
                      <label className="vf-label" htmlFor="bp-text">
                        Business context (text)
                      </label>
                      <textarea
                        id="bp-text"
                        value={businessPlanText}
                        onChange={(e) => setBusinessPlanText(e.target.value)}
                        rows={10}
                        className="vf-input mt-1 min-h-[200px] resize-y font-sans"
                      />
                    </div>

                    <div>
                      <label className="vf-label" htmlFor="bp-notes">
                        Notes
                      </label>
                      <textarea
                        id="bp-notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={4}
                        className="vf-input mt-1 min-h-[100px] resize-y"
                        placeholder="What changed, open questions, decisions…"
                      />
                    </div>

                    {error && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
                        {error}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={deleteSelected}
                        disabled={deleting}
                        className="rounded-xl border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deleting ? 'Deleting…' : 'Delete snapshot'}
                      </button>
                      <button
                        type="button"
                        onClick={saveEdits}
                        disabled={saving}
                        className="vf-btn-outline px-5 py-2.5 text-sm disabled:opacity-50"
                      >
                        {saving ? 'Saving…' : 'Save changes to this version'}
                      </button>
                      <button
                        type="button"
                        onClick={saveAsNewVersion}
                        disabled={savingNewVersion || !activeResponseSetId}
                        className="vf-btn-primary px-6 py-2.5 text-sm disabled:opacity-50"
                        title={!activeResponseSetId ? 'Open assessment first' : 'Create a new snapshot row'}
                      >
                        {savingNewVersion ? 'Saving…' : 'Save as new version'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#666666]">Select a version on the left, or save context from the assessment.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

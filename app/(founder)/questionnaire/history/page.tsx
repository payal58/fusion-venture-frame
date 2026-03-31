'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

type Submission = {
  id: string;
  submitted_at: string;
  score: number;
  stage: string;
  intake: { question_text: string; value: unknown }[];
  followups: { id: string; question: string; options: { id: string; label: string }[] }[];
  followup_answers: Record<string, string>;
};

export default function QuestionnaireHistoryPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [items, setItems] = useState<Submission[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user || profile?.role !== 'founder') return;
    (async () => {
      setLoadingItems(true);
      setError(null);
      const token = await getAccessToken();
      const res = await fetch('/api/questionnaire/submissions', { headers: authHeaders(token) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? 'Could not load submissions.');
        setLoadingItems(false);
        return;
      }
      setItems(Array.isArray(data) ? data : []);
      setOpenId((prev) => prev ?? (Array.isArray(data) && data[0]?.id ? data[0].id : null));
      setLoadingItems(false);
    })();
  }, [user, profile?.role, getAccessToken]);

  const open = useMemo(() => items.find((i) => i.id === openId) ?? null, [items, openId]);

  const deleteSubmission = async (id: string) => {
    const ok = window.confirm('Delete this submission? This cannot be undone.');
    if (!ok) return;
    setDeleting(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch(`/api/questionnaire/submissions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      setError(data?.error ?? 'Could not delete submission.');
      return;
    }
    setItems((prev) => prev.filter((s) => s.id !== id));
    setOpenId((prev) => (prev === id ? null : prev));
  };

  if (loading) return <LoadingState label="Loading…" />;
  if (!user || profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/questionnaire" className="text-sm font-semibold text-[#1E5F8E] hover:underline">
          ← Questionnaire
        </Link>
        <Link href="/questionnaire/assessment" className="vf-btn-primary px-5 py-2 text-sm">
          Retake assessment →
        </Link>
      </div>

      <div className="rounded-2xl border border-[#0a3b5c]/25 bg-gradient-to-br from-[#062C4A] to-[#1E5F8E] p-6 text-white shadow-xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2D016]/95">Assessment history</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">Your past submissions</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/90">
          Review your intake ratings and the AI follow-ups you answered. Retake anytime if your business changes — your checklist progress is kept.
        </p>
      </div>

      {loadingItems ? (
        <LoadingState label="Loading submissions…" className="mt-8 min-h-[20vh] py-8" />
      ) : error ? (
        <p className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">{error}</p>
      ) : items.length === 0 ? (
        <div className="vf-card mt-8 p-8 text-center">
          <p className="text-[#666666]">No submissions yet.</p>
          <Link href="/questionnaire/assessment" className="vf-btn-primary mt-4 inline-flex px-6 py-2.5 text-sm">
            Take the assessment
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="vf-card-interactive p-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Submissions</h2>
              <div className="mt-3 space-y-2">
                {items.map((s) => {
                  const active = s.id === openId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setOpenId(s.id)}
                      className={`w-full rounded-xl border px-3 py-3 text-left transition ${
                        active ? 'border-[#F2D016] bg-[#fffef5] shadow-md ring-1 ring-[#F2D016]/40' : 'border-[#e8ecf2] bg-white hover:bg-[#f8fafc]'
                      }`}
                    >
                      <p className="text-xs font-medium text-[#888888]">{new Date(s.submitted_at).toLocaleString()}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#062C4A] capitalize">{s.stage.replace(/_/g, ' ')}</p>
                        <span className="rounded-full bg-[#e8f4fc] px-2 py-0.5 text-xs font-semibold text-[#1E5F8E]">
                          {s.score}/100
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="vf-card-interactive p-5">
              {open ? (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#062C4A]">Submission details</p>
                      <p className="mt-1 text-sm text-[#666666]">Taken {new Date(open.submitted_at).toLocaleString()}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#f4f6f9] px-3 py-1 text-xs font-semibold text-[#666666] ring-1 ring-[#e8ecf2]">
                        {open.score}/100 · {open.stage.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteSubmission(open.id)}
                        disabled={deleting}
                        className="rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deleting ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">Intake responses (Q1–Q5)</h3>
                    <div className="mt-3 space-y-3">
                      {open.intake.map((q, idx) => (
                        <div key={`${idx}-${q.question_text}`} className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                          <p className="text-sm font-semibold text-[#062C4A]">Q{idx + 1}</p>
                          <p className="mt-1 text-sm text-[#555555]">{q.question_text}</p>
                          <p className="mt-2 text-sm font-bold text-[#062C4A]">Answer: {String(q.value ?? '')}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">AI follow-ups</h3>
                    <div className="mt-3 space-y-3">
                      {(open.followups ?? []).length === 0 ? (
                        <p className="text-sm text-[#666666]">No follow-ups stored for this submission.</p>
                      ) : (
                        (open.followups ?? []).map((fq, idx) => (
                          <div key={fq.id} className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                            <p className="text-sm font-semibold text-[#062C4A]">Follow-up Q{idx + 1}</p>
                            <p className="mt-1 text-sm text-[#555555]">{fq.question}</p>
                            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#888888]">Your answer</p>
                            <p className="mt-1 text-sm font-bold text-[#062C4A]">
                              {(() => {
                                const chosen = open.followup_answers?.[fq.id] ?? '';
                                const label = (fq.options ?? []).find((o) => o.id === chosen)?.label;
                                return label ?? (chosen ? `Option ${chosen}` : '—');
                              })()}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#666666]">Select a submission.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

interface Question {
  id: string;
  order_index: number;
  question_text: string;
  question_type: string;
  max_score: number;
}

const DOMAIN_NAMES = ['Market viability', 'Product & solution', 'Execution & risk', 'Growth & metrics'];

function splitQuestionsIntoDomains(questions: Question[]): { id: string; name: string; items: Question[] }[] {
  const sorted = [...questions].sort((a, b) => a.order_index - b.order_index);
  if (sorted.length === 0) {
    return DOMAIN_NAMES.map((name, i) => ({ id: `d${i}`, name, items: [] as Question[] }));
  }
  const n = DOMAIN_NAMES.length;
  const chunk = Math.ceil(sorted.length / n);
  return DOMAIN_NAMES.map((name, i) => ({
    id: `d${i}`,
    name,
    items: sorted.slice(i * chunk, (i + 1) * chunk),
  }));
}

export default function AdminQuestionnairePage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [questionnaires, setQuestionnaires] = useState<{ id: string; title: string }[]>([]);
  const [selectedQId, setSelectedQId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [editing, setEditing] = useState<Question | null>(null);
  const [newText, setNewText] = useState('');
  const [addQuestionText, setAddQuestionText] = useState('');
  const [newMaxScore, setNewMaxScore] = useState(5);
  const [activeDomainId, setActiveDomainId] = useState<string>('d0');

  const token = useCallback(() => getAccessToken(), [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const t = await token();
      const res = await fetch('/api/questionnaires', { headers: authHeaders(t) });
      if (res.ok) {
        const data = await res.json();
        setQuestionnaires(Array.isArray(data) ? data : []);
        if (data?.[0]?.id) setSelectedQId(data[0].id);
      }
    })();
  }, [user, token]);

  useEffect(() => {
    if (!selectedQId) return;
    (async () => {
      const t = await token();
      const res = await fetch(`/api/admin/questions?questionnaire_id=${selectedQId}`, { headers: authHeaders(t) });
      if (res.ok) {
        const data = await res.json();
        setQuestions(Array.isArray(data) ? data : []);
      }
    })();
  }, [selectedQId, token]);

  const domains = useMemo(() => splitQuestionsIntoDomains(questions), [questions]);

  const activeDomain = useMemo(
    () => domains.find((d) => d.id === activeDomainId) ?? domains[0],
    [domains, activeDomainId]
  );

  useEffect(() => {
    if (domains.length && !domains.some((d) => d.id === activeDomainId)) {
      setActiveDomainId(domains[0].id);
    }
  }, [domains, activeDomainId]);

  const handleSaveEdit = async () => {
    if (!editing) return;
    const t = await token();
    const res = await fetch('/api/admin/questions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({
        id: editing.id,
        question_text: newText || editing.question_text,
        max_score: newMaxScore,
      }),
    });
    if (res.ok) {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === editing.id ? { ...q, question_text: newText || editing.question_text, max_score: newMaxScore } : q
        )
      );
      setEditing(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this question?')) return;
    const t = await token();
    const res = await fetch(`/api/admin/questions?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${t}` },
    });
    if (res.ok) setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleAdd = async () => {
    const text = addQuestionText.trim();
    if (!selectedQId || !text) return;
    const t = await token();
    const res = await fetch('/api/admin/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({
        questionnaire_id: selectedQId,
        question_text: text,
        max_score: newMaxScore,
        order_index: questions.length,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setQuestions((prev) => [...prev, data]);
      setAddQuestionText('');
    }
  };

  if (loading) {
    return (
      <div className="w-full py-8">
        <LoadingState label="Loading questionnaire admin…" />
      </div>
    );
  }
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  if (profile?.role !== 'admin') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied. Admin only.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef]">
              Admin
            </span>
            <span className="text-xs font-semibold text-[#888888]">Assessment</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Questionnaire management</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#666666]">
            Organize questions by domain, edit copy, and set max score per item. Changes apply to new submissions.
          </p>
        </div>
      </div>

      <div className="mb-6 vf-card p-4 md:p-5">
        <label className="vf-label" htmlFor="questionnaire-select">
          Active questionnaire
        </label>
        <select
          id="questionnaire-select"
          value={selectedQId ?? ''}
          onChange={(e) => setSelectedQId(e.target.value || null)}
          className="vf-input mt-2 max-w-md"
        >
          {questionnaires.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="vf-card p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#888888]">Domains</p>
            <p className="mt-1 text-xs text-[#666666]">Questions are grouped evenly for navigation; edit any item below.</p>
            <nav className="mt-4 flex flex-col gap-1">
              {domains.map((d) => {
                const count = d.items.length;
                const active = d.id === activeDomainId;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setActiveDomainId(d.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                      active ? 'bg-[#062C4A] text-[#F2D016]' : 'text-[#062C4A] hover:bg-[#f4f6f9]'
                    }`}
                  >
                    <span className="min-w-0 pr-2">{d.name}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        active ? 'bg-white/15 text-white' : 'bg-[#eef1f5] text-[#555555]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9">
          <div className="vf-card p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e8ecf2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#062C4A]">{activeDomain?.name ?? 'Questions'}</h2>
                <p className="mt-1 text-sm text-[#666666]">
                  {activeDomain?.items.length ?? 0} question{(activeDomain?.items.length ?? 0) === 1 ? '' : 's'} in this
                  section
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {(activeDomain?.items ?? []).map((q) => (
                <div key={q.id} className="rounded-xl border border-[#e8ecf2] bg-[#fafbfc] p-4">
              {editing?.id === q.id ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <textarea
                    value={newText}
                    onChange={(e) => setNewText(e.target.value)}
                    rows={4}
                    className="vf-input min-h-[7rem] w-full flex-1 resize-y py-2 text-sm sm:min-w-[16rem]"
                  />
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={newMaxScore}
                        onChange={(e) => setNewMaxScore(Number(e.target.value))}
                        className="vf-input w-20 py-2 text-sm"
                      />
                      <div className="flex gap-2">
                        <button type="button" onClick={handleSaveEdit} className="vf-btn-secondary px-3 py-2 text-sm">
                          Save
                        </button>
                        <button type="button" onClick={() => setEditing(null)} className="vf-btn-outline px-3 py-2 text-sm">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#062C4A]">{q.question_text}</p>
                        <p className="mt-1 text-xs text-[#666666]">
                          Max score: {q.max_score} · Order: {q.order_index}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(q);
                            setNewText(q.question_text);
                            setNewMaxScore(q.max_score);
                          }}
                          className="vf-btn-outline px-3 py-1.5 text-xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q.id)}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {activeDomain && activeDomain.items.length === 0 && (
                <p className="rounded-xl border border-dashed border-[#d0d7e0] bg-white px-4 py-8 text-center text-sm text-[#888888]">
                  No questions in this domain yet. Add a question below — it will be appended to the questionnaire.
                </p>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-[#e8ecf2] pt-6 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label className="vf-label" htmlFor="add-q">
                  New question
                </label>
                <textarea
                  id="add-q"
                  value={addQuestionText}
                  onChange={(e) => setAddQuestionText(e.target.value)}
                  placeholder="Type the full question text…"
                  rows={5}
                  className="vf-input mt-1.5 min-h-[10rem] w-full resize-y py-3 text-sm leading-relaxed"
                />
              </div>
              <input
                type="number"
                min={1}
                max={10}
                value={newMaxScore}
                onChange={(e) => setNewMaxScore(Number(e.target.value))}
                className="vf-input w-20 py-2.5 text-sm"
              />
              <button type="button" onClick={handleAdd} className="vf-btn-primary px-5 py-2.5 text-sm">
                Add question
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

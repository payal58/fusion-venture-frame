'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { formatApiError } from '@/lib/client-api-error';
import { LoadingState } from '@/components/LoadingState';

type FollowupMcq = {
  id: string;
  question: string;
  options: { id: string; label: string }[];
};

const DRAFT_DEBOUNCE_MS = 900;

export default function AssessmentPage() {
  const router = useRouter();
  const { user, profile, loading, getAccessToken } = useAuth();
  const [questionnaire, setQuestionnaire] = useState<{ id: string; title: string } | null>(null);
  const [responseSetId, setResponseSetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [businessPlanText, setBusinessPlanText] = useState('');
  const [businessPlanFile, setBusinessPlanFile] = useState<File | null>(null);
  const [uploadingPlan, setUploadingPlan] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [generatingFollowups, setGeneratingFollowups] = useState(false);
  const [followupQuestions, setFollowupQuestions] = useState<FollowupMcq[]>([]);
  const [followupAnswers, setFollowupAnswers] = useState<Record<string, string>>({});
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [followupsJobId, setFollowupsJobId] = useState<string | null>(null);
  const [followupsJobStatus, setFollowupsJobStatus] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [contextHistory, setContextHistory] = useState<
    { id: string; business_plan_text: string | null; business_plan_file_name: string | null; notes: string | null; created_at: string }[]
  >([]);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const responseSetIdRef = useRef<string | null>(null);

  useEffect(() => {
    responseSetIdRef.current = responseSetId;
  }, [responseSetId]);

  const ensureResponseSet = useCallback(async () => {
    if (responseSetIdRef.current || !questionnaire) return responseSetIdRef.current;
    const t = await getAccessToken();
    const res = await fetch('/api/questionnaire/response-set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ questionnaire_id: questionnaire.id }),
    });
    const data = await res.json();
    if (data?.id) {
      setResponseSetId(data.id);
      responseSetIdRef.current = data.id;
      return data.id as string;
    }
    return null;
  }, [questionnaire]);

  const flushDraftPatch = useCallback(
    async (text: string): Promise<string | null> => {
      const rsId = await ensureResponseSet();
      if (!rsId) return null;
      const t = await getAccessToken();
      const res = await fetch('/api/questionnaire/response-set', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
        body: JSON.stringify({ response_set_id: rsId, business_plan_text: text }),
      });
      if (!res.ok) return null;
      return rsId;
    },
    [ensureResponseSet]
  );

  useEffect(() => {
    if (!user?.id || profile?.role !== 'founder') return;

    let cancelled = false;
    (async () => {
      const t = await getAccessToken();
      const headers = authHeaders(t);
      const qRes = await fetch('/api/questionnaires', { headers });
      if (!qRes.ok || cancelled) return;
      const questionnaires = await qRes.json();
      const q = Array.isArray(questionnaires) ? questionnaires[0] : null;
      if (!q || cancelled) return;
      setQuestionnaire(q);

      const rsRes = await fetch(`/api/questionnaire/response-set?questionnaire_id=${q.id}`, { headers });
      if (!rsRes.ok || cancelled) return;
      const rs = await rsRes.json();
      if (rs?.id && !cancelled) {
        setResponseSetId(rs.id);
        responseSetIdRef.current = rs.id;
        setSubmitted(rs.status === 'submitted');
        const plan = rs.business_plan_text ?? '';
        setBusinessPlanText(plan);

        const stored = rs.ai_followup_questions;
        if (Array.isArray(stored) && stored.length > 0) {
          setFollowupQuestions(stored as FollowupMcq[]);
        }
        setFollowupAnswers(
          rs.ai_followup_answers && typeof rs.ai_followup_answers === 'object'
            ? (rs.ai_followup_answers as Record<string, string>)
            : {}
        );

        const hRes = await fetch('/api/questionnaire/context-history?scope=all', { headers });
        if (hRes.ok && !cancelled) {
          const history = await hRes.json();
          setContextHistory(Array.isArray(history) ? history : []);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, profile?.role]);

  useEffect(() => {
    if (submitted || !questionnaire) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      setDraftSaving(true);
      void flushDraftPatch(businessPlanText).finally(() => setDraftSaving(false));
    }, DRAFT_DEBOUNCE_MS);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [businessPlanText, submitted, questionnaire, flushDraftPatch]);

  useEffect(() => {
    if (!responseSetId) return;
    if (followupQuestions.length === 0) return;
    if (followupsJobId) return;

    const t = setTimeout(async () => {
      const tokenValue = await getAccessToken();
      await fetch('/api/questionnaire/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(tokenValue) },
        body: JSON.stringify({
          response_set_id: responseSetId,
          action: 'save_answers',
          answers: followupAnswers,
        }),
      });
    }, 300);

    return () => clearTimeout(t);
  }, [responseSetId, followupQuestions.length, followupAnswers]);

  const savingFollowupsRef = useRef(false);
  useEffect(() => {
    if (!responseSetId) return;
    if (followupQuestions.length === 0) return;

    const saveNow = async () => {
      if (savingFollowupsRef.current) return;
      savingFollowupsRef.current = true;
      try {
        const tokenValue = await getAccessToken();
        await fetch('/api/questionnaire/followups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders(tokenValue) },
          body: JSON.stringify({
            response_set_id: responseSetId,
            action: 'save_answers',
            answers: followupAnswers,
          }),
        });
      } finally {
        savingFollowupsRef.current = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void saveNow();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [responseSetId, followupQuestions.length, followupAnswers]);

  const resetAssessment = useCallback(async () => {
    if (!questionnaire) return;
    const t = await getAccessToken();
    const res = await fetch('/api/questionnaire/response-set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ questionnaire_id: questionnaire.id, reset: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? 'Could not reset assessment.');
      return;
    }
    setSubmitted(false);
    const newId = data.id ?? null;
    setResponseSetId(newId);
    responseSetIdRef.current = newId;
    setFollowupQuestions([]);
    setFollowupAnswers({});
    setBusinessPlanText('');
    setBusinessPlanFile(null);
  }, [questionnaire]);

  const generateFollowups = async () => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    setDraftSaving(true);
    const rsId = await flushDraftPatch(businessPlanText);
    setDraftSaving(false);

    if (!rsId) {
      setError('Could not create response set.');
      return;
    }
    if (!businessPlanText.trim() && !businessPlanFile) {
      setError('Write a few sentences about your idea (or attach a file), then try again.');
      return;
    }

    setUploadingPlan(true);
    setError(null);
    const t = await getAccessToken();

    if (businessPlanFile) {
      const form = new FormData();
      form.append('response_set_id', rsId);
      form.append('business_plan_text', businessPlanText);
      form.append('file', businessPlanFile);
      const intakeRes = await fetch('/api/questionnaire/intake', {
        method: 'POST',
        headers: authHeaders(t),
        body: form,
      });
      setUploadingPlan(false);
      if (!intakeRes.ok) {
        const errData = await intakeRes.json().catch(() => ({}));
        setError(errData?.error ?? 'Could not process file.');
        return;
      }
      setBusinessPlanFile(null);
      const hRes = await fetch('/api/questionnaire/context-history?scope=all', {
        headers: authHeaders(t),
      });
      if (hRes.ok) {
        const history = await hRes.json();
        setContextHistory(Array.isArray(history) ? history : []);
      }
    } else if (businessPlanText.trim()) {
      const form = new FormData();
      form.append('response_set_id', rsId);
      form.append('business_plan_text', businessPlanText);
      const intakeRes = await fetch('/api/questionnaire/intake', {
        method: 'POST',
        headers: authHeaders(t),
        body: form,
      });
      setUploadingPlan(false);
      if (!intakeRes.ok) {
        const errData = await intakeRes.json().catch(() => ({}));
        setError(errData?.error ?? 'Could not save to My Notebook.');
        return;
      }
      const hRes = await fetch('/api/questionnaire/context-history?scope=all', {
        headers: authHeaders(t),
      });
      if (hRes.ok) {
        const history = await hRes.json();
        setContextHistory(Array.isArray(history) ? history : []);
      }
    } else {
      setUploadingPlan(false);
    }

    setGeneratingFollowups(true);
    setError(null);
    const tokenFollowups = await getAccessToken();
    const res = await fetch('/api/questionnaire/followups?async=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(tokenFollowups) },
      body: JSON.stringify({ response_set_id: rsId, action: 'generate' }),
    });
    setGeneratingFollowups(false);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(formatApiError(data, 'Could not generate questions.'));
      return;
    }

    if (data?.queued && data?.job?.id) {
      setFollowupsJobId(String(data.job.id));
      setFollowupSource('gemini');
      setFollowupsJobStatus('queued');
      return;
    }

    setError('Unexpected response from server.');
  };

  useEffect(() => {
    if (!followupsJobId) return;
    if (!user?.id) return;

    let cancelled = false;
    const poll = async () => {
      const t = await getAccessToken();
      const res = await fetch(`/api/ai/jobs?id=${encodeURIComponent(followupsJobId)}`, { headers: authHeaders(t) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (!cancelled) setError(formatApiError(data, 'Could not fetch job status.'));
        return;
      }
      const job = data?.job;
      const status = String(job?.status ?? '');
      if (!cancelled) setFollowupsJobStatus(status || null);
      if (status === 'succeeded') {
        const questions = Array.isArray(job?.result?.questions) ? (job.result.questions as unknown[]) : [];
        const normalized = questions
          .map((q, i) => {
            if (!q || typeof q !== 'object') return null;
            const obj = q as { id?: string; question?: string; options?: { id?: string; label?: string }[] };
            const opts = Array.isArray(obj.options) ? obj.options : [];
            const clean = opts
              .map((o, j) => ({
                id: o?.id ?? String.fromCharCode(97 + j),
                label: (o?.label ?? '').toString().trim(),
              }))
              .filter((o) => o.label.length > 0)
              .slice(0, 4);
            if (!obj.question?.trim() || clean.length === 0) return null;
            while (clean.length < 4) clean.push({ id: `x${clean.length + 1}`, label: 'Not sure yet' });
            return { id: (obj.id ?? `q${i + 1}`).toString(), question: obj.question, options: clean };
          })
          .filter(Boolean) as FollowupMcq[];

        if (!cancelled) {
          const prevIds = new Set(followupQuestions.map((q) => q.id));
          const nextIds = new Set(normalized.map((q) => q.id));
          const changed =
            prevIds.size !== nextIds.size || [...prevIds].some((id) => !nextIds.has(id));
          setFollowupQuestions(normalized);
          // Only clear answers if the question set actually changed.
          if (changed) setFollowupAnswers({});
          setFollowupsJobId(null);
          setFollowupsJobStatus(null);
        }
        return;
      }
      if (status === 'failed') {
        if (!cancelled) {
          setError(job?.error ? String(job.error) : 'AI job failed.');
          setFollowupsJobId(null);
          setFollowupsJobStatus(null);
        }
        return;
      }
      if (!cancelled) setTimeout(poll, 1200);
    };

    void poll();
    return () => {
      cancelled = true;
    };
  }, [followupsJobId, user?.id]);

  const handleSubmit = async () => {
    if (followupQuestions.length === 0) {
      setError('Generate your questions first.');
      return;
    }
    const allFollowupsAnswered = followupQuestions.every((q) => {
      const ans = followupAnswers[q.id] ?? '';
      return ans.trim().length > 0;
    });
    if (!allFollowupsAnswered) {
      setError('Please answer every question.');
      return;
    }
    const rsId = responseSetIdRef.current ?? (await ensureResponseSet());
    if (!rsId) {
      setError('Could not create response set.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const t = await getAccessToken();
    await fetch('/api/questionnaire/followups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({
        response_set_id: rsId,
        action: 'save_answers',
        answers: followupAnswers,
      }),
    });
    const res = await fetch('/api/questionnaire/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ response_set_id: rsId, followup_questions: followupQuestions, followup_answers: followupAnswers }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(formatApiError(data, 'Submit failed.'));
      return;
    }
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('vf_checklist_intro', '1');
    }
    router.push('/tasks');
  };

  if (loading || !user) {
    return <LoadingState label="Loading assessment…" />;
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8">
        <p className="text-[#666666]">Access denied.</p>
        <Link href="/" className="mt-3 inline-block font-semibold text-[#1E5F8E] hover:underline">
          Go home
        </Link>
      </div>
    );
  }

  const canGenerate = Boolean(businessPlanText.trim()) || Boolean(businessPlanFile);
  const allAnswered =
    followupQuestions.length > 0 && followupQuestions.every((q) => (followupAnswers[q.id] ?? '').trim().length > 0);

  return (
    <div className="w-full">
      <div className="mb-8 border-b border-[#e8ecf2] pb-6">
        <span className="rounded-full bg-sky-100 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-900 ring-1 ring-sky-200">
          Assessment
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Tell us about your idea</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#666666]">
          Write what you are building in your own words. Your draft saves automatically. We will create a short, simple quiz,
          then suggest next steps and tasks based on your answers.
        </p>
      </div>

      {submitted && (
        <div className="vf-card mb-6 p-5">
          <p className="text-sm font-semibold text-[#062C4A]">You already submitted this assessment.</p>
          <p className="mt-1 text-sm text-[#666666]">Start a new cycle to refresh your questions and plan.</p>
          <button type="button" onClick={resetAssessment} className="vf-btn-outline mt-3 text-sm">
            Start new assessment
          </button>
        </div>
      )}

      {!submitted && (
        <div className="space-y-8">
          <section className="vf-card p-5 md:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-[#062C4A]">Step 1 — Your idea or context</h2>
                <p className="mt-1 text-sm text-[#666666]">
                  A few sentences is enough. You can attach a PDF or text file. When you generate questions, we save this
                  context to My Notebook and then build your quiz.
                </p>
              </div>
              <Link href="/questionnaire/context-history" className="vf-btn-outline shrink-0 text-sm">
                Open My Notebook
              </Link>
            </div>

            <label className="vf-label mt-4 block" htmlFor="idea-text">
              What are you working on?
            </label>
            <textarea
              id="idea-text"
              value={businessPlanText}
              onChange={(e) => {
                setBusinessPlanText(e.target.value);
              }}
              rows={6}
              className="vf-input mt-2 min-h-[160px] resize-y"
              placeholder="Example: I want to help small shops track inventory with a simple phone app…"
            />

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#888888]">
              {draftSaving ? <span>Saving draft…</span> : <span>Draft saves automatically</span>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".pdf,.txt,.md,.json,.csv"
                onChange={(e) => setBusinessPlanFile(e.target.files?.[0] ?? null)}
                className="text-sm text-[#555555]"
              />
              {businessPlanFile && (
                <span className="text-xs text-[#555555]">Selected: {businessPlanFile.name}</span>
              )}
            </div>

            {contextHistory.length > 0 && (
              <p className="mt-3 text-xs text-[#888888]">
                Latest notebook entry: {new Date(contextHistory[0].created_at).toLocaleString()}
              </p>
            )}
          </section>

          <section className="vf-card p-5 md:p-6">
            <h2 className="text-lg font-semibold text-[#062C4A]">Step 2 — Your questions</h2>
            <p className="mt-1 text-sm text-[#666666]">
              We build a tiny multiple-choice quiz from what you wrote. Questions stay in plain language.
            </p>
            <button
              type="button"
              disabled={!canGenerate || generatingFollowups || uploadingPlan}
              onClick={() => void generateFollowups()}
              className="vf-btn-primary mt-4 px-6 disabled:opacity-50"
            >
              {generatingFollowups || followupsJobId ? 'Creating questions…' : 'Generate my questions'}
            </button>
            {followupsJobId && (
              <p className="mt-3 text-xs text-[#888888]">
                Status: <span className="font-semibold">{followupsJobStatus ?? 'working'}</span>
              </p>
            )}

            {followupQuestions.length === 0 ? (
              <p className="mt-4 text-sm text-[#666666]">Type your idea above — your draft saves automatically — then generate.</p>
            ) : (
              <div className="mt-6 space-y-4">
                {followupSource ? (
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">Powered by {followupSource}</p>
                ) : null}
                {followupQuestions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                    <p className="text-sm font-semibold text-[#062C4A]">Question {idx + 1}</p>
                    <p className="mt-2 text-sm text-[#062C4A]">{q.question}</p>
                    <div className="mt-3 grid gap-2">
                      {q.options.map((opt) => {
                        const checked = (followupAnswers[q.id] ?? '') === opt.id;
                        return (
                          <label
                            key={`${q.id}-${opt.id}`}
                            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                              checked
                                ? 'border-[#1E5F8E] bg-[#e8f4fc] text-[#062C4A] ring-2 ring-[#F2D016]/25'
                                : 'border-[#e0e4ea] bg-white hover:bg-[#f8fafc]'
                            }`}
                          >
                            <span className="min-w-0 flex-1">{opt.label}</span>
                            <input
                              type="radio"
                              name={q.id}
                              value={opt.id}
                              checked={checked}
                              onChange={() => setFollowupAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e8ecf2] bg-[#fafbfc] p-5">
            <div>
              <h2 className="text-sm font-semibold text-[#062C4A]">Step 3 — Finish</h2>
              <p className="text-sm text-[#666666]">
                Submit to get your stage and personalized tasks. You will not see a numeric score on your dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || followupQuestions.length === 0 || !allAnswered}
              className="vf-btn-primary px-8 disabled:opacity-50"
            >
              {submitting ? 'Submitting…' : 'Submit assessment'}
            </button>
          </section>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

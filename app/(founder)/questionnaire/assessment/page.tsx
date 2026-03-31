'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import { QuestionnaireStepper } from '@/components/QuestionnaireStepper';
import { ProgressTracker } from '@/components/ProgressTracker';
const STEPS_PER_PAGE = 5;

const INTAKE_CATEGORY_LABELS = [
  'Foundational clarity',
  'Strategic fit',
  'Market validation',
  'Execution readiness',
  'Risk & focus',
];

export default function QuestionnairePage() {
  const router = useRouter();
  const { user, profile, loading, getAccessToken } = useAuth();
  const [questionnaire, setQuestionnaire] = useState<{ id: string; title: string } | null>(null);
  const [questions, setQuestions] = useState<
    { id: string; question_text: string; order_index: number; max_score: number }[]
  >([]);
  const [responseSetId, setResponseSetId] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, number>>({});
  const [currentStep, setCurrentStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [businessPlanText, setBusinessPlanText] = useState('');
  const [businessPlanFile, setBusinessPlanFile] = useState<File | null>(null);
  const [uploadingPlan, setUploadingPlan] = useState(false);
  const [generatingFollowups, setGeneratingFollowups] = useState(false);
  const [followupQuestions, setFollowupQuestions] = useState<
    { id: string; question: string; options: { id: string; label: string }[] }[]
  >([]);
  const [followupAnswers, setFollowupAnswers] = useState<Record<string, string>>({});
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [contextHistory, setContextHistory] = useState<
    {
      id: string;
      business_plan_text: string | null;
      business_plan_file_name: string | null;
      notes: string | null;
      created_at: string;
    }[]
  >([]);
  const [intakeSaved, setIntakeSaved] = useState(false);
  const [rightTab, setRightTab] = useState<'snapshot' | 'followups'>('snapshot');

  const token = useCallback(() => getAccessToken(), [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const t = await token();
      const headers = authHeaders(t);
      const qRes = await fetch('/api/questionnaires', { headers });
      if (!qRes.ok) return;
      const questionnaires = await qRes.json();
      const q = Array.isArray(questionnaires) ? questionnaires[0] : null;
      if (!q) return;
      setQuestionnaire(q);
      const questionsRes = await fetch(`/api/questionnaire/questions?questionnaire_id=${q.id}`, { headers });
      if (!questionsRes.ok) return;
      const qList = await questionsRes.json();
      setQuestions(qList);

      const rsRes = await fetch(`/api/questionnaire/response-set?questionnaire_id=${q.id}`, { headers });
      const rs = await rsRes.json();
      if (rs?.id) {
        setResponseSetId(rs.id);
        setSubmitted(rs.status === 'submitted');
        setBusinessPlanText(rs.business_plan_text ?? '');
        setIntakeSaved(Boolean(rs.business_plan_text || rs.business_plan_file_name));
        // Follow-ups are generated fresh via Gemini each time; do not preload from Supabase.
        setFollowupQuestions([]);
        setRightTab('snapshot');
        setFollowupAnswers(
          rs.ai_followup_answers && typeof rs.ai_followup_answers === 'object'
            ? (rs.ai_followup_answers as Record<string, string>)
            : {}
        );
        const rRes = await fetch(`/api/questionnaire/responses?response_set_id=${rs.id}`, { headers });
        const rList = await rRes.json();
        const map: Record<string, number> = {};
        (rList || []).forEach((r: { question_id: string; value: unknown }) => {
          const v = Number(r.value);
          if (Number.isFinite(v)) map[r.question_id] = v;
        });
        setResponses(map);
        const hRes = await fetch('/api/questionnaire/context-history?scope=all', { headers });
        if (hRes.ok) {
          const history = await hRes.json();
          setContextHistory(Array.isArray(history) ? history : []);
        }
      }
    })();
  }, [user, token]);

  // Persist follow-up answers as the user types so tab switching doesn't wipe state.
  useEffect(() => {
    if (!responseSetId) return;
    if (followupQuestions.length === 0) return;

    const t = setTimeout(async () => {
      const tokenValue = await token();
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
  }, [responseSetId, followupQuestions.length, followupAnswers, token]);

  // Extra safety: if the user switches away from the tab/app, make a final save.
  const savingFollowupsRef = useRef(false);
  useEffect(() => {
    if (!responseSetId) return;
    if (followupQuestions.length === 0) return;

    const saveNow = async () => {
      if (savingFollowupsRef.current) return;
      savingFollowupsRef.current = true;
      try {
        const tokenValue = await token();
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
  }, [responseSetId, followupQuestions.length, followupAnswers, token]);

  const ensureResponseSet = useCallback(async () => {
    if (responseSetId || !questionnaire) return responseSetId;
    const t = await token();
    const res = await fetch('/api/questionnaire/response-set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ questionnaire_id: questionnaire.id }),
    });
    const data = await res.json();
    if (data?.id) {
      setResponseSetId(data.id);
      return data.id;
    }
    return null;
  }, [questionnaire, responseSetId, token]);

  const resetAssessment = useCallback(async () => {
    if (!questionnaire) return;
    const t = await token();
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
    setResponseSetId(data.id ?? null);
    setResponses({});
    setBusinessPlanText('');
    setBusinessPlanFile(null);
    setFollowupQuestions([]);
    setFollowupAnswers({});
    setCurrentStep(0);
    setIntakeSaved(false);
  }, [questionnaire, token]);

  const autosave = useCallback(
    async (questionId: string, value: number) => {
      const rsId = responseSetId ?? (await ensureResponseSet());
      if (!rsId) return;
      setSaving(true);
      const t = await token();
      await fetch('/api/questionnaire/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
        body: JSON.stringify({ response_set_id: rsId, question_id: questionId, value }),
      });
      setSaving(false);
    },
    [responseSetId, ensureResponseSet, token]
  );

  const handleChange = (questionId: string, value: number) => {
    setResponses((prev) => ({ ...prev, [questionId]: value }));
    autosave(questionId, value);
  };

  const intakeQuestions = questions.slice(0, 5);
  const totalSteps = Math.ceil(intakeQuestions.length / STEPS_PER_PAGE) || 1;
  const stepQuestions = intakeQuestions.slice(
    currentStep * STEPS_PER_PAGE,
    (currentStep + 1) * STEPS_PER_PAGE
  );
  const steps = Array.from({ length: totalSteps }, (_, i) => ({
    id: String(i),
    label: `Q${i * STEPS_PER_PAGE + 1}–${Math.min((i + 1) * STEPS_PER_PAGE, intakeQuestions.length)}`,
  }));

  const handleSubmit = async () => {
    if (!intakeCompleted) {
      setError('Please answer all 5 intake questions first.');
      return;
    }
    if (followupQuestions.length === 0) {
      setError('Generate and answer the personalized follow-up questions before submitting.');
      return;
    }
    const allFollowupsAnswered = followupQuestions.every((q) => {
      const ans = followupAnswers[q.id] ?? '';
      return ans.trim().length > 0;
    });
    if (!allFollowupsAnswered) {
      setError('Please answer all follow-up questions before submitting.');
      return;
    }
    const rsId = responseSetId ?? (await ensureResponseSet());
    if (!rsId) {
      setError('Could not create response set.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const t = await token();
    if (followupQuestions.length > 0) {
      await fetch('/api/questionnaire/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
        body: JSON.stringify({
          response_set_id: rsId,
          action: 'save_answers',
          answers: followupAnswers,
        }),
      });
    }
    const res = await fetch('/api/questionnaire/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ response_set_id: rsId, followup_questions: followupQuestions, followup_answers: followupAnswers }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data?.error || 'Submit failed.');
      return;
    }
    router.push('/dashboard');
  };

  const answeredCount = intakeQuestions.filter((q) => responses[q.id] != null).length;
  const intakeCompleted = intakeQuestions.length > 0 && intakeQuestions.every((q) => responses[q.id] != null);
  const isLastStep = currentStep >= totalSteps - 1;

  const saveBusinessIntake = async () => {
    const rsId = responseSetId ?? (await ensureResponseSet());
    if (!rsId) {
      setError('Could not create response set.');
      return;
    }
    setUploadingPlan(true);
    setError(null);
    const t = await token();
    const form = new FormData();
    form.append('response_set_id', rsId);
    form.append('business_plan_text', businessPlanText);
    if (businessPlanFile) form.append('file', businessPlanFile);
    const res = await fetch('/api/questionnaire/intake', {
      method: 'POST',
      headers: authHeaders(t),
      body: form,
    });
    setUploadingPlan(false);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error ?? 'Could not save business context.');
      return;
    }
    setBusinessPlanText('');
    setBusinessPlanFile(null);
    setIntakeSaved(true);
    if (rsId) {
      const hRes = await fetch('/api/questionnaire/context-history?scope=all', {
        headers: authHeaders(t),
      });
      if (hRes.ok) {
        const history = await hRes.json();
        setContextHistory(Array.isArray(history) ? history : []);
      }
    }
  };

  const generateFollowups = async () => {
    const rsId = responseSetId ?? (await ensureResponseSet());
    if (!rsId) {
      setError('Could not create response set.');
      return;
    }
    setGeneratingFollowups(true);
    setError(null);
    const t = await token();
    const res = await fetch('/api/questionnaire/followups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(t) },
      body: JSON.stringify({ response_set_id: rsId, action: 'generate' }),
    });
    setGeneratingFollowups(false);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error ?? 'Could not generate follow-up questions.');
      return;
    }
    setFollowupSource(typeof data?.source === 'string' ? data.source : null);
    const normalized = (Array.isArray(data?.questions) ? (data.questions as unknown[]) : [])
      .map((q, i) => {
        if (!q || typeof q !== 'object') return null;
        const obj = q as { id?: string; question?: string; options?: { id?: string; label?: string }[] };
        const opts = Array.isArray(obj.options) ? obj.options : [];
        const clean = opts
          .map((o, j) => ({ id: o?.id ?? String.fromCharCode(97 + j), label: (o?.label ?? '').toString().trim() }))
          .filter((o) => o.label.length > 0)
          .slice(0, 4);
        if (!obj.question?.trim() || clean.length === 0) return null;
        while (clean.length < 4) clean.push({ id: `x${clean.length + 1}`, label: 'Other' });
        return { id: (obj.id ?? `q${i + 1}`).toString(), question: obj.question, options: clean };
      })
      .filter(Boolean) as { id: string; question: string; options: { id: string; label: string }[] }[];
    setFollowupQuestions(normalized);
    setFollowupAnswers({});
    setRightTab('followups');
  };

  if (loading || !user) {
    return <LoadingState label="Loading questionnaire…" />;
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

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-sky-100 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-900 ring-1 ring-sky-200">
              Assessment module
            </span>
            <span className="text-xs font-semibold text-[#666666]">
              Q1–Q5 {intakeCompleted ? 'completed' : 'in progress'}
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">
            Startup readiness assessment
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#666666]">
            {questionnaire?.title ?? 'Questionnaire'} — rate each item, add business context, then open tailored follow-ups.
          </p>
        </div>
        <div className="w-full max-w-xs shrink-0 lg:pt-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#888888]">Intake progress</p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e8ecf2]">
            <div
              className="h-full rounded-full bg-[#F2D016]"
              style={{
                width: `${intakeQuestions.length ? Math.round((answeredCount / intakeQuestions.length) * 100) : 0}%`,
              }}
            />
          </div>
          <p className="mt-1 text-right text-xs font-semibold text-[#062C4A]">
            {intakeQuestions.length ? Math.round((answeredCount / intakeQuestions.length) * 100) : 0}%
          </p>
        </div>
        {intakeCompleted ? (
          <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:justify-end">
            <button
              type="button"
              onClick={() => setRightTab('followups')}
              className="vf-btn-outline px-4 py-2 text-sm"
            >
              Follow-ups panel
            </button>
            <button
              type="button"
              disabled={generatingFollowups}
              onClick={() => void generateFollowups()}
              className="vf-btn-primary px-5 py-2 text-sm disabled:opacity-50"
            >
              {generatingFollowups ? 'Generating…' : 'Generate follow-ups'}
            </button>
          </div>
        ) : null}
      </div>

      {submitted && (
        <div className="vf-card mb-5 p-5">
          <p className="text-sm font-semibold text-[#062C4A]">Assessment already submitted</p>
          <p className="mt-1 text-sm text-[#666666]">
            Start a new assessment cycle to regenerate customized questions and plans.
          </p>
          <button type="button" onClick={resetAssessment} className="vf-btn-outline mt-3 text-sm">
            Start new assessment
          </button>
        </div>
      )}

      {questions.length > 0 && !submitted && (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="vf-card p-5">
                <ProgressTracker current={answeredCount} total={intakeQuestions.length} label="Intake progress" />
              </div>
              <QuestionnaireStepper steps={steps} currentIndex={currentStep} onStepClick={setCurrentStep} />

              <div className="mt-2 space-y-5">
                {stepQuestions.map((q, idx) => {
                  const qn = currentStep * STEPS_PER_PAGE + idx;
                  const cat = INTAKE_CATEGORY_LABELS[qn] ?? 'Assessment';
                  return (
                  <div key={q.id} className="vf-card-interactive p-5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1E5F8E]">{cat}</p>
                    <div className="mt-2 flex items-start justify-between gap-3">
                      <p className="font-medium leading-snug text-[#062C4A]">{q.question_text}</p>
                      <span className="shrink-0 rounded-full bg-[#F2D016]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1E5F8E]">
                        Q{qn + 1}
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handleChange(q.id, n)}
                          className={`min-w-[2.75rem] rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                            responses[q.id] === n
                              ? 'border-[#1E5F8E] bg-gradient-to-b from-[#1E5F8E] to-[#0F4C75] text-white shadow-md ring-2 ring-[#F2D016]/35'
                              : 'border-[#e0e4ea] bg-white text-[#333333] hover:border-[#1E5F8E]/40 hover:bg-[#f8fafc]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex justify-between text-xs font-medium text-[#888888]">
                      <span>Not at all</span>
                      <span>Crystal clear</span>
                    </div>
                  </div>
                )})}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
                  disabled={currentStep === 0}
                  className="vf-btn-outline disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Previous
                </button>
                {isLastStep ? (
                  <span className="text-sm text-[#666666]">
                    Next: generate follow-ups, then submit below.
                  </span>
                ) : (
                  <button type="button" onClick={() => setCurrentStep((s) => s + 1)} className="vf-btn-primary px-6">
                    Next
                  </button>
                )}
              </div>
              {saving && <p className="text-xs font-medium text-[#666666]">Saving…</p>}

              {intakeCompleted && (
                <div className="vf-card-interactive mt-4 border border-[#F2D016]/40 bg-gradient-to-br from-[#e8f4fc] via-white to-[#fffef5] p-5 shadow-md">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#062C4A]">Ready for your tailored follow-ups</p>
                      <p className="mt-1 text-sm text-[#555555]">
                        Generate AI questions from your answers and business context, answer every follow-up, then submit your assessment.
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setRightTab('followups')}
                        className="vf-btn-outline px-4 py-2.5 text-sm"
                      >
                        Open follow-ups
                      </button>
                      <button
                        type="button"
                        disabled={generatingFollowups}
                        onClick={() => void generateFollowups()}
                        className="vf-btn-primary px-6 py-2.5 text-sm disabled:opacity-50"
                      >
                        {generatingFollowups ? 'Generating…' : 'Generate follow-ups'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="vf-card p-3">
                <div className="flex gap-2 rounded-xl bg-[#f4f6f9] p-1">
                  <button
                    type="button"
                    onClick={() => setRightTab('snapshot')}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      rightTab === 'snapshot' ? 'bg-white text-[#062C4A] shadow-sm ring-1 ring-[#F2D016]/40' : 'text-[#666666] hover:text-[#062C4A]'
                    }`}
                  >
                    Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('followups')}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      rightTab === 'followups' ? 'bg-white text-[#062C4A] shadow-sm ring-1 ring-[#F2D016]/40' : 'text-[#666666] hover:text-[#062C4A]'
                    }`}
                  >
                    Follow-ups
                  </button>
                </div>
              </div>

              {rightTab === 'snapshot' ? (
                <div className="vf-card-interactive p-5">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#062C4A]">Business context</p>
                      <p className="mt-1 text-sm text-[#666666]">
                        Add your business plan text (or PDF). This makes your follow-up questions specific.
                      </p>
                    </div>
                    {responseSetId ? (
                      <Link
                        href="/questionnaire/context-history"
                        className="vf-btn-outline text-sm px-4 py-2"
                      >
                        Open canvas →
                      </Link>
                    ) : null}
                  </div>

                  <div className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                    <label className="vf-label" htmlFor="business-plan">
                      Snapshot notes
                    </label>
                    <textarea
                      id="business-plan"
                      value={businessPlanText}
                      onChange={(e) => {
                        setBusinessPlanText(e.target.value);
                        setIntakeSaved(false);
                      }}
                      rows={5}
                      className="vf-input mt-2 min-h-[140px] resize-y"
                      placeholder="Paste your business model, customer, value prop, traction, risks, constraints…"
                    />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="file"
                          accept=".pdf,.txt,.md,.json,.csv"
                          onChange={(e) => setBusinessPlanFile(e.target.files?.[0] ?? null)}
                          className="text-sm text-[#555555]"
                        />
                        <button
                          type="button"
                          onClick={saveBusinessIntake}
                          disabled={uploadingPlan}
                          className="vf-btn-primary px-5 disabled:opacity-50"
                        >
                          {uploadingPlan ? 'Saving…' : 'Save snapshot'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {intakeSaved ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-100">
                            Saved
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#f4f6f9] px-2 py-0.5 text-xs font-semibold text-[#666666]">
                            Not saved
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {contextHistory.length > 0 ? (
                    <div className="mt-4 rounded-xl bg-[#e8f4fc] p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">Latest snapshot</p>
                      <p className="mt-1 text-xs text-[#666666]">{new Date(contextHistory[0].created_at).toLocaleString()}</p>
                      <p className="mt-2 line-clamp-3 text-sm text-[#0a3b5c]">
                        {contextHistory[0].business_plan_text || 'No text snapshot.'}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-[#666666]">Save a snapshot to see it appear here.</p>
                  )}
                </div>
              ) : null}

              {rightTab === 'followups' ? (
                <div className="vf-card p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#062C4A]">Adaptive follow-ups</p>
                      <p className="mt-1 text-sm text-[#666666]">
                        After your first 5 intake questions, Gemini generates tailored follow-ups. Answer them all to unlock submit.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!intakeCompleted || generatingFollowups}
                      onClick={generateFollowups}
                      className="vf-btn-secondary px-4 py-2 text-sm disabled:opacity-50"
                    >
                      {generatingFollowups ? 'Generating…' : 'Generate follow-ups'}
                    </button>
                  </div>

                  {followupQuestions.length === 0 ? (
                    <div className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                      <p className="text-sm font-medium text-[#062C4A]">Ready when you are.</p>
                      <p className="mt-1 text-sm text-[#666666]">
                        Complete all intake questions (Q1–Q5), then click <span className="font-semibold">Generate</span>.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {followupSource ? (
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">
                          Source: {followupSource}
                        </p>
                      ) : null}
                      {followupQuestions.map((q, idx) => (
                        <div key={q.id} className="rounded-xl border border-[#e8ecf2] bg-white p-4">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <p className="font-semibold text-[#062C4A]">Follow-up Q{idx + 1}</p>
                            <span className="rounded-full bg-[#F2D016]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1E5F8E]">
                              Tailored
                            </span>
                          </div>
                          <p className="text-sm text-[#0a3b5c]">{q.question}</p>
                          <div className="mt-3 grid gap-2">
                            {q.options.map((opt) => {
                              const checked = (followupAnswers[q.id] ?? '') === opt.id;
                              return (
                                <label
                                  key={`${q.id}-${opt.id}`}
                                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                                    checked
                                      ? 'border-[#1E5F8E] bg-[#e8f4fc] text-[#062C4A] ring-2 ring-[#F2D016]/25'
                                      : 'border-[#e0e4ea] bg-white text-[#333333] hover:bg-[#f8fafc]'
                                  }`}
                                >
                                  <span className="min-w-0 flex-1">{opt.label}</span>
                                  <input
                                    type="radio"
                                    name={q.id}
                                    value={opt.id}
                                    checked={checked}
                                    onChange={() =>
                                      setFollowupAnswers((prev) => ({
                                        ...prev,
                                        [q.id]: opt.id,
                                      }))
                                    }
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={
                        submitting ||
                        !intakeCompleted ||
                        followupQuestions.length === 0 ||
                        !followupQuestions.every((q) => (followupAnswers[q.id] ?? '').trim().length > 0)
                      }
                      className="vf-btn-primary px-7 disabled:opacity-50"
                    >
                      {submitting ? 'Submitting…' : 'Submit assessment'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
              {error}
            </p>
          )}

          {!submitted && questions.length > 0 && (
            <div className="mt-10 rounded-2xl border border-[#0a3b5c]/25 bg-gradient-to-br from-[#062C4A] via-[#0b3555] to-[#1E5F8E] p-6 text-white shadow-xl md:p-8">
              <span className="inline-flex rounded-full bg-[#F2D016] px-3 py-1 text-[10px] font-bold uppercase text-[#062C4A]">
                Pro founder tip
              </span>
              <h3 className="mt-4 text-lg font-bold md:text-xl">Accelerate your readiness with mentorship</h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90">
                Combine this assessment with advisor feedback — sharper ICP, faster validation loops, and clearer next
                milestones.
              </p>
              <a
                href="mailto:support@ventureframe.local"
                className="mt-5 inline-flex text-sm font-bold text-[#F2D016] hover:underline"
              >
                Connect with an advisor →
              </a>
            </div>
          )}
        </>
      )}
      {questionnaire && questions.length === 0 && (
        <div className="vf-card mt-4 p-8 text-center">
          <p className="text-[#666666]">No questions in this questionnaire yet.</p>
        </div>
      )}
    </div>
  );
}

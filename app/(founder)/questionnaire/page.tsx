'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import { QuestionnaireDiagnosticIntro } from '@/components/QuestionnaireDiagnosticIntro';

export default function QuestionnaireLandingPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [title, setTitle] = useState('Diagnostic Questionnaire');
  const [answered, setAnswered] = useState(0);
  const [total, setTotal] = useState(5);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const t = await getAccessToken();
      const headers = authHeaders(t);
      const qRes = await fetch('/api/questionnaires', { headers });
      if (!qRes.ok) return;
      const questionnaires = await qRes.json();
      const q = Array.isArray(questionnaires) ? questionnaires[0] : null;
      if (!q) return;
      setTitle(q.title ?? 'Diagnostic Questionnaire');

      const rsRes = await fetch(`/api/questionnaire/response-set?questionnaire_id=${q.id}`, { headers });
      const rs = await rsRes.json();
      if (!rs?.id) {
        setAnswered(0);
        return;
      }

      const questionsRes = await fetch(`/api/questionnaire/questions?questionnaire_id=${q.id}`, { headers });
      if (!questionsRes.ok) return;
      const qList = await questionsRes.json();
      const intake = Array.isArray(qList) ? qList.slice(0, 5) : [];
      setTotal(intake.length || 5);

      const rRes = await fetch(`/api/questionnaire/responses?response_set_id=${rs.id}`, { headers });
      if (!rRes.ok) return;
      const rList = await rRes.json();
      const map: Record<string, number> = {};
      (rList || []).forEach((r: { question_id: string; value: unknown }) => {
        const v = Number(r.value);
        if (Number.isFinite(v)) map[r.question_id] = v;
      });
      const done = intake.filter((q) => map[q.id] != null).length;
      setAnswered(done);
    })();
  }, [user, getAccessToken]);

  if (loading || !user) {
    return <LoadingState label="Loading…" />;
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <QuestionnaireDiagnosticIntro title={title} intakeAnswered={answered} intakeTotal={total} submitted={false} />
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/questionnaire/assessment" className="vf-btn-primary px-8 py-3 text-base">
          Open assessment →
        </Link>
        <Link href="/questionnaire/history" className="vf-btn-outline px-8 py-3 text-base">
          View past submissions
        </Link>
        <Link href="/questionnaire/context-history" className="vf-btn-outline px-8 py-3 text-base">
          Open context canvas
        </Link>
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { LoadingState } from '@/components/LoadingState';

export default function QuestionnaireLandingPage() {
  const { user, profile, loading } = useAuth();

  if (loading || !user) {
    return <LoadingState label="Loading…" />;
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[var(--vf-muted)]">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-8 border-b border-[var(--vf-border)] pb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--vf-text)] md:text-3xl">Assessment</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--vf-muted)]">
          Share your idea in plain language, get a short personalized quiz, then receive tasks and a roadmap based on what
          you said.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/questionnaire/assessment" className="vf-btn-primary px-8 py-3 text-base">
          Start or continue assessment
        </Link>
        <Link href="/questionnaire/context-history" className="vf-btn-outline px-8 py-3 text-base">
          My Notebook
        </Link>
        <Link href="/questionnaire/history" className="vf-btn-outline px-8 py-3 text-base">
          Past submissions
        </Link>
      </div>
    </div>
  );
}

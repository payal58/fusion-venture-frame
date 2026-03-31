'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { SubmissionReviewCard } from '@/components/SubmissionReviewCard';

interface Founder {
  id: string;
  email: string | null;
  full_name: string | null;
  created_at: string;
}

export default function ConsultantDashboardPage() {
  const router = useRouter();
  const { user, profile, loading, getAccessToken } = useAuth();
  const [founders, setFounders] = useState<Founder[]>([]);

  const fetchFounders = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/consultant/founders', {
      headers: authHeaders(token),
    });
    if (res.ok) {
      const data = await res.json();
      setFounders(Array.isArray(data) ? data : []);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    fetchFounders();
  }, [user, fetchFounders]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
        <LoadingState label="Loading consultant workspace…" />
      </div>
    );
  }
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  if (profile?.role !== 'consultant') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 md:px-6">
        <div className="vf-card p-8 text-center">
          <p className="text-[#666666]">Access denied. Consultant only.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <PageHeader
        eyebrow="Consultant"
        title="Dashboard"
        description="Review assigned founders, track task progress, and open detailed views when you’re ready to give feedback."
      />
      <div className="mt-2 space-y-4">
        {founders.map((f) => (
          <FounderRow
            key={f.id}
            founder={f}
            getAccessToken={getAccessToken}
            onView={() => router.push(`/consultant/user/${f.id}`)}
          />
        ))}
      </div>
      {founders.length === 0 && (
        <div className="vf-card mt-4 p-8 text-center">
          <p className="text-[#666666]">No founders assigned to you yet.</p>
        </div>
      )}
    </div>
  );
}

function FounderRow({
  founder,
  getAccessToken,
  onView,
}: {
  founder: Founder;
  getAccessToken: () => Promise<string | null>;
  onView: () => void;
}) {
  const [stage, setStage] = useState<{ stage: string; score: number } | null>(null);
  const [tasks, setTasks] = useState<{ status: string }[]>([]);

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      const res = await fetch(`/api/consultant/user/${founder.id}`, {
        headers: authHeaders(token),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.stage) setStage({ stage: data.stage.stage, score: data.stage.score });
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
    })();
  }, [founder.id, getAccessToken]);

  const completedCount = tasks.filter((t) => t.status === 'approved').length;

  return (
    <SubmissionReviewCard
      founderName={founder.full_name ?? ''}
      founderEmail={founder.email ?? ''}
      stage={stage?.stage}
      score={stage?.score}
      taskCount={tasks.length}
      completedCount={completedCount}
      onView={onView}
    />
  );
}

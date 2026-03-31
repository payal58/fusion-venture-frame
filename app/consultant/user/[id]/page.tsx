'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { ChecklistTaskCard } from '@/components/ChecklistTaskCard';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import type { TaskStatus } from '@/lib/types';

interface TaskItem {
  id: string;
  status: TaskStatus;
  consultant_feedback: string | null;
  template?: { title: string; description: string | null };
  display_title?: string | null;
  display_description?: string | null;
}

export default function ConsultantUserPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { user, profile, loading, getAccessToken } = useAuth();
  const [founder, setFounder] = useState<{ id: string; email: string | null; full_name: string | null } | null>(null);
  const [stage, setStage] = useState<{ stage: string; score: number } | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);

  const fetchData = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch(`/api/consultant/user/${id}`, {
      headers: authHeaders(token),
    });
    if (!res.ok) {
      if (res.status === 403) router.push('/consultant/dashboard');
      return;
    }
    const data = await res.json();
    setFounder(data.founder);
    setStage(data.stage ?? null);
    setTasks(Array.isArray(data.tasks) ? data.tasks : []);
  }, [id, getAccessToken, router]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user, id, fetchData]);

  const handleStatusChange = useCallback(
    async (taskId: string, status: TaskStatus, feedback?: string) => {
      const token = await getAccessToken();
      const res = await fetch(`/api/checklist/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ status, consultant_feedback: feedback }),
      });
      if (res.ok) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status, consultant_feedback: feedback ?? t.consultant_feedback } : t
          )
        );
      }
    },
    [getAccessToken]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
        <LoadingState label="Loading founder…" />
      </div>
    );
  }
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  if (profile?.role !== 'consultant') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 md:px-6">
        <div className="vf-card p-8 text-center">
          <p className="text-[#666666]">Access denied.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
      <Link
        href="/consultant/dashboard"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E5F8E] hover:underline"
      >
        ← Back to dashboard
      </Link>
      <PageHeader
        eyebrow="Founder"
        title={founder?.full_name || founder?.email || 'Founder'}
        description={founder?.email ?? ''}
        action={
          stage ? (
            <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-xs font-semibold capitalize text-[#1E5F8E] ring-1 ring-[#1E5F8E]/15">
              {stage.stage.replace('_', ' ')} · {stage.score}
            </span>
          ) : null
        }
      />

      <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">Checklist tasks</h2>
      <div className="mt-4 space-y-4">
        {tasks.map((t) => (
          <ChecklistTaskCard
            key={t.id}
            id={t.id}
            title={t.display_title ?? t.template?.title ?? 'Task'}
            description={t.display_description ?? t.template?.description ?? null}
            status={t.status}
            consultantFeedback={t.consultant_feedback}
            onStatusChange={handleStatusChange}
            isConsultant
          />
        ))}
      </div>
      {tasks.length === 0 && !founder && <LoadingState label="Loading tasks…" className="min-h-[12vh] py-6" />}
      {tasks.length === 0 && founder && (
        <div className="vf-card mt-4 p-8 text-center">
          <p className="text-[#666666]">No tasks yet.</p>
        </div>
      )}
    </div>
  );
}

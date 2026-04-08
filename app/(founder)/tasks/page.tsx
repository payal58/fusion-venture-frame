'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { ChecklistTaskCard } from '@/components/ChecklistTaskCard';
import { LoadingState } from '@/components/LoadingState';
import type { TaskEvidenceItem } from '@/components/ChecklistTaskCard';
import type { TaskStatus } from '@/lib/types';

interface TaskItem {
  id: string;
  status: TaskStatus;
  consultant_feedback: string | null;
  updated_at?: string;
  template?: { title: string; description: string | null };
  display_title?: string | null;
  display_description?: string | null;
  evidence?: TaskEvidenceItem[];
}

export default function TasksPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [checklistIntroOpen, setChecklistIntroOpen] = useState(false);

  const fetchTasks = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/checklist', { headers: authHeaders(token) });
    if (res.ok) {
      const data = await res.json();
      setTasks(Array.isArray(data) ? data : []);
    }
    setLoadingTasks(false);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    fetchTasks();
  }, [user?.id, fetchTasks]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem('vf_checklist_intro') === '1') {
      sessionStorage.removeItem('vf_checklist_intro');
      setChecklistIntroOpen(true);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const token = await getAccessToken();
      const res = await fetch('/api/stage', { headers: authHeaders(token) });
      if (!res.ok || cancelled) return;
      const data = await res.json();
      if (data?.stage && !cancelled) {
        setStageLabel(String(data.stage).replace(/_/g, ' '));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleStatusChange = useCallback(
    async (taskId: string, status: TaskStatus, feedback?: string) => {
      const token = await getAccessToken();
      const res = await fetch(`/api/checklist/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
    []
  );

  const handleUploadEvidence = useCallback(
    async (taskId: string, file: File) => {
      const token = await getAccessToken();
      const form = new FormData();
      form.append('file', file);
      form.append('user_task_id', taskId);
      const res = await fetch('/api/evidence', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (res.ok) fetchTasks();
    },
    [fetchTasks]
  );

  const openEvidence = useCallback(
    async (evidenceId: string) => {
      const token = await getAccessToken();
      const res = await fetch(`/api/evidence/download?id=${evidenceId}`, { headers: authHeaders(token) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return;
      if (data?.url) window.open(data.url, '_blank', 'noopener,noreferrer');
    },
    []
  );

  const completed = tasks.filter((t) => t.status === 'approved').length;
  const pct = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

  const defaultExpandedIndex = useMemo(() => {
    const action = tasks.findIndex((t) => t.status === 'rejected');
    if (action >= 0) return action;
    const sub = tasks.findIndex((t) => t.status === 'submitted');
    if (sub >= 0) return sub;
    return 0;
  }, [tasks]);

  if (loading || !user) {
    return <LoadingState label="Loading checklist…" />;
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
      {checklistIntroOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#062C4A]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checklist-intro-title"
        >
          <div className="vf-card max-w-md p-6 shadow-[0_20px_50px_rgba(6,44,74,0.2)]">
            <h2 id="checklist-intro-title" className="text-lg font-bold text-[#062C4A]">
              Your checklist is ready
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#444444]">
              This is your current task list based on your business context and latest assessment. Work through items in
              order, upload evidence, and submit for review when you are ready.
            </p>
            <button
              type="button"
              className="vf-btn-primary mt-6 w-full py-2.5 text-sm font-semibold"
              onClick={() => setChecklistIntroOpen(false)}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-[#888888]" aria-label="Breadcrumb">
        <Link href="/dashboard" className="font-medium hover:text-[#062C4A] hover:underline">
          Home
        </Link>
        <span aria-hidden>/</span>
        <span className="font-medium text-[#555555]">Tasks</span>
        <span aria-hidden>/</span>
        <span className="font-semibold text-[#062C4A]">Checklist</span>
      </nav>

      <div className="mt-5 flex flex-col gap-8 lg:mt-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#062C4A] ring-1 ring-[#c5dcef]">
            {stageLabel ? `${stageLabel} · checklist` : 'Execution checklist'}
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#062C4A] md:text-4xl">Checklist</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#555555] md:text-base">
            Work through your tasks in order. Upload evidence, submit for review, and resolve feedback so your venture stays
            execution-ready.
          </p>
        </div>

        {tasks.length > 0 && (
          <div className="w-full shrink-0 rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-[0_8px_30px_rgba(6,44,74,0.06)] lg:w-80">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#888888]">Completion</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-[#062C4A]">
              {pct}% <span className="text-sm font-semibold text-[#888888]">approved</span>
            </p>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#e8ecf2]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] to-[#F2D016]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-[#666666]">
              <span className="font-semibold text-[#062C4A]">{completed}</span> of {tasks.length} tasks
            </p>
            {stageLabel && (
              <p className="mt-4 text-right text-[10px] font-bold uppercase tracking-[0.12em] text-[#aaaaaa]">
                {stageLabel}
              </p>
            )}
          </div>
        )}
      </div>

      {loadingTasks ? (
        <LoadingState label="Loading tasks…" className="mt-10 min-h-[20vh] py-8" />
      ) : (
        <>
          <div className="mt-10 space-y-3">
            {tasks.map((t, i) => (
              <ChecklistTaskCard
                key={t.id}
                id={t.id}
                title={t.display_title ?? t.template?.title ?? 'Task'}
                description={t.display_description ?? t.template?.description ?? null}
                status={t.status}
                consultantFeedback={t.consultant_feedback}
                evidence={t.evidence}
                taskUpdatedAt={t.updated_at ?? null}
                onStatusChange={handleStatusChange}
                onUploadEvidence={handleUploadEvidence}
                onOpenEvidence={openEvidence}
                defaultExpanded={i === defaultExpandedIndex}
              />
            ))}
          </div>
          {tasks.length === 0 && !loadingTasks && (
            <div className="vf-card mt-10 p-8 text-center">
              <p className="text-[#666666]">No checklist yet. Complete the questionnaire to generate one.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

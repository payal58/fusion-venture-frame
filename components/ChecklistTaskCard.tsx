'use client';

import { useState } from 'react';
import type { TaskStatus } from '@/lib/types';

export type TaskEvidenceItem = {
  id: string;
  file_name: string | null;
  created_at: string;
};

interface ChecklistTaskCardProps {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  consultantFeedback?: string | null;
  evidence?: TaskEvidenceItem[];
  taskUpdatedAt?: string | null;
  onStatusChange?: (taskId: string, status: TaskStatus, feedback?: string) => Promise<void>;
  onUploadEvidence?: (taskId: string, file: File) => Promise<void>;
  onOpenEvidence?: (evidenceId: string) => Promise<void>;
  isConsultant?: boolean;
  defaultExpanded?: boolean;
}

const BADGE: Record<
  TaskStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'NOT STARTED',
    className: 'bg-[#eef1f5] text-[#555555] ring-1 ring-[#dde3ea]',
  },
  in_progress: {
    label: 'IN PROGRESS',
    className: 'bg-sky-50 text-sky-900 ring-1 ring-sky-100',
  },
  submitted: {
    label: 'SUBMITTED',
    className: 'bg-[#F2D016]/25 text-[#5c4a00] ring-1 ring-[#F2D016]/50',
  },
  approved: {
    label: 'APPROVED',
    className: 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-100',
  },
  rejected: {
    label: 'ACTION NEEDED',
    className: 'bg-red-50 text-red-900 ring-1 ring-red-100',
  },
};

const PRIORITY: Record<
  TaskStatus,
  { label: string; className: string }
> = {
  rejected: { label: 'HIGH', className: 'bg-red-50 text-red-800 ring-1 ring-red-100' },
  submitted: { label: 'MEDIUM', className: 'bg-amber-50 text-amber-900 ring-1 ring-amber-100' },
  in_progress: { label: 'MEDIUM', className: 'bg-amber-50 text-amber-900 ring-1 ring-amber-100' },
  pending: { label: 'LOW', className: 'bg-[#eef1f5] text-[#555555] ring-1 ring-[#dde3ea]' },
  approved: { label: 'DONE', className: 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-100' },
};

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function ChecklistTaskCard({
  id,
  title,
  description,
  status,
  consultantFeedback,
  evidence = [],
  taskUpdatedAt,
  onStatusChange,
  onUploadEvidence,
  onOpenEvidence,
  isConsultant,
  defaultExpanded = false,
}: ChecklistTaskCardProps) {
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);

  const lastActivity = evidence.length > 0 ? evidence[0]?.created_at : taskUpdatedAt ?? null;
  const hasEvidence = evidence.length > 0;
  const badge = BADGE[status];
  const priority = PRIORITY[status];
  const needsAction = status === 'rejected';

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadEvidence) return;
    setUploading(true);
    try {
      await onUploadEvidence(id, file);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleApprove = async () => {
    if (!onStatusChange || !isConsultant) return;
    setSubmitting(true);
    try {
      await onStatusChange(id, 'approved', feedback);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!onStatusChange || !isConsultant) return;
    setSubmitting(true);
    try {
      await onStatusChange(id, 'rejected', feedback);
    } finally {
      setSubmitting(false);
    }
  };

  const primaryActionLabel =
    status === 'pending'
      ? 'Start'
      : status === 'approved'
        ? 'View'
        : status === 'rejected'
          ? 'Fix'
          : 'Edit';

  const rowPrimary = () => {
    if (isConsultant) return;
    if (status === 'pending' && onStatusChange) {
      void onStatusChange(id, 'in_progress');
      setExpanded(true);
      return;
    }
    if (status === 'rejected' && onStatusChange) {
      void onStatusChange(id, 'in_progress');
      setExpanded(true);
      return;
    }
    setExpanded(true);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-white shadow-[0_4px_20px_rgba(6,44,74,0.06)] ${
        needsAction ? 'border-red-200' : 'border-[#e8ecf2]'
      }`}
    >
      {needsAction && (
        <div className="absolute bottom-0 left-0 top-0 w-1 bg-gradient-to-b from-red-500 to-red-600" aria-hidden />
      )}

      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f4f6f9] text-lg sm:mt-0">
            {status === 'approved' ? (
              <span className="text-emerald-600">✓</span>
            ) : needsAction ? (
              <span className="font-bold text-red-600">!</span>
            ) : status === 'pending' ? (
              <span className="h-3 w-3 rounded-full border-2 border-[#c5ccd6]" aria-hidden />
            ) : (
              <span className="text-[#1E5F8E]">◆</span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold leading-snug text-[#062C4A]">{title}</h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] ${priority.className}`}
              >
                {priority.label}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            {description && (
              <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[#666666] sm:line-clamp-1">{description}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#888888]">
              {hasEvidence && <span className="font-semibold text-[#1E5F8E]">{evidence.length} file(s)</span>}
              <span>Updated {formatWhen(lastActivity)}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 pl-8 sm:pl-0">
          {!isConsultant && status !== 'approved' && (
            <button
              type="button"
              onClick={rowPrimary}
              className="rounded-xl bg-[#062C4A] px-4 py-2 text-xs font-bold text-[#F2D016] shadow-sm hover:bg-[#0a3d66]"
            >
              {primaryActionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e8ecf2] bg-[#fafbfc] text-[#666666] hover:bg-[#f4f6f9]"
            aria-expanded={expanded}
            title={expanded ? 'Collapse' : 'Details'}
          >
            {expanded ? '▴' : '▾'}
          </button>
        </div>
      </div>

      {!expanded && !isConsultant && needsAction && onStatusChange && (
        <div className="border-t border-red-100 bg-red-50/50 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              void onStatusChange(id, 'in_progress');
            }}
            className="rounded-lg bg-[#062C4A] px-4 py-2 text-sm font-semibold text-[#F2D016] shadow-sm hover:bg-[#0a3d66]"
          >
            Fix now
          </button>
        </div>
      )}

      {expanded && (
        <div className="space-y-4 border-t border-[#eef1f5] px-5 pb-5 pt-4">
          {consultantFeedback && (
            <blockquote className="rounded-xl border border-[#e8ecf2] bg-[#fafbfc] px-4 py-3 text-sm italic text-[#444444]">
              “{consultantFeedback}”
            </blockquote>
          )}

          {!isConsultant && status !== 'approved' && status !== 'rejected' && (
            <div className="rounded-xl border border-[#e8ecf2] bg-[#f8fafc] px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5F8E]">Submission details</p>
              <p className="mt-1 text-sm text-[#333333]">
                <span className="font-semibold">{badge.label.replace(/_/g, ' ')}</span>
                {hasEvidence && (
                  <span className="text-[#666666]">
                    {' '}
                    · {evidence.length} file{evidence.length === 1 ? '' : 's'} uploaded
                  </span>
                )}
              </p>
            </div>
          )}

          {hasEvidence && !isConsultant && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5F8E]">Files</p>
              <ul className="mt-2 space-y-2">
                {evidence.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8ecf2] bg-white px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8f4fc] text-xs font-bold text-[#1E5F8E]">
                        PDF
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#062C4A]">{ev.file_name ?? 'File'}</p>
                        <p className="text-xs text-[#888888]">Uploaded {formatWhen(ev.created_at)}</p>
                      </div>
                    </div>
                    {onOpenEvidence && (
                      <button
                        type="button"
                        onClick={() => onOpenEvidence(ev.id)}
                        className="shrink-0 text-sm font-semibold text-[#1E5F8E] hover:underline"
                      >
                        Download
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!isConsultant && status !== 'approved' && status !== 'rejected' && (
              <>
                {status === 'pending' && onStatusChange && (
                  <button
                    type="button"
                    onClick={() => onStatusChange(id, 'in_progress')}
                    className="rounded-xl border border-[#062C4A] bg-white px-4 py-2 text-sm font-semibold text-[#062C4A] hover:bg-[#f4f6f9]"
                  >
                    Start
                  </button>
                )}
                {status === 'in_progress' && onStatusChange && (
                  <button
                    type="button"
                    onClick={() => onStatusChange(id, 'submitted')}
                    className="vf-btn-primary px-5 py-2 text-sm"
                  >
                    Mark submitted
                  </button>
                )}
                {onUploadEvidence && (status === 'in_progress' || status === 'submitted') && (
                  <label className="cursor-pointer rounded-xl border border-[#d0d7e0] bg-white px-4 py-2 text-sm font-semibold text-[#062C4A] hover:bg-[#fafbfc]">
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      onChange={handleFile}
                      disabled={uploading}
                    />
                    {uploading ? 'Uploading…' : hasEvidence ? 'Replace / add file' : 'Upload evidence'}
                  </label>
                )}
              </>
            )}
            {isConsultant && status === 'submitted' && (
              <>
                <input
                  type="text"
                  placeholder="Feedback (optional)"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  className="vf-input max-w-xs py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={submitting}
                  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
                >
                  Reject
                </button>
              </>
            )}
          </div>

          {consultantFeedback && !isConsultant && (status === 'submitted' || status === 'rejected') && (
            <div className="flex flex-wrap gap-2 border-t border-[#eef1f5] pt-4">
              <button type="button" className="vf-btn-primary px-5 py-2 text-sm">
                Review feedback
              </button>
              {onUploadEvidence && (
                <label className="vf-btn-outline cursor-pointer px-5 py-2 text-sm">
                  <input type="file" className="hidden" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={handleFile} />
                  Replace document
                </label>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

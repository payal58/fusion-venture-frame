'use client';

interface SubmissionReviewCardProps {
  founderName: string;
  founderEmail: string;
  stage?: string;
  score?: number;
  taskCount: number;
  completedCount: number;
  onView: () => void;
}

export function SubmissionReviewCard({
  founderName,
  founderEmail,
  stage,
  score,
  taskCount,
  completedCount,
  onView,
}: SubmissionReviewCardProps) {
  const pct = taskCount > 0 ? Math.round((completedCount / taskCount) * 100) : 0;

  return (
    <div className="vf-card-interactive p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-semibold text-[#062C4A]">{founderName || 'No name'}</h3>
          <p className="mt-0.5 truncate text-sm text-[#666666]">{founderEmail}</p>
          {stage != null && (
            <p className="mt-2 inline-flex items-center gap-2 text-xs capitalize text-[#1E5F8E]">
              <span className="rounded-full bg-[#e8f4fc] px-2 py-0.5 font-semibold ring-1 ring-[#1E5F8E]/15">
                {stage.replace('_', ' ')}
              </span>
              {score != null && <span className="text-[#666666]">Score {score}</span>}
            </p>
          )}
          <div className="mt-3 max-w-sm">
            <div className="mb-1 flex justify-between text-xs text-[#666666]">
              <span>Tasks approved</span>
              <span className="tabular-nums">
                {completedCount}/{taskCount} ({pct}%)
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#e8ecf2]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] to-[#F2D016] transition-[width]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onView}
          className="vf-btn-primary shrink-0 self-start px-5 py-2.5 text-sm"
        >
          Review
        </button>
      </div>
    </div>
  );
}

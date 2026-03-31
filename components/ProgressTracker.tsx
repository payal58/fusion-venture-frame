'use client';

interface ProgressTrackerProps {
  current: number;
  total: number;
  label?: string;
}

export function ProgressTracker({ current, total, label }: ProgressTrackerProps) {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;

  return (
    <div className="w-full">
      {label && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[#062C4A]">{label}</p>
          <span className="text-xs font-medium tabular-nums text-[#666666]">{pct}%</span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e8ecf2] shadow-inner">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] via-[#2a7ab8] to-[#F2D016] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-[#777777]">
        {current} of {total}
        {!label && ` (${pct}%)`}
      </p>
    </div>
  );
}

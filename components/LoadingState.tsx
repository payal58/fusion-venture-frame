'use client';

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({ label = 'Loading…', className = '' }: LoadingStateProps) {
  return (
    <div
      className={`flex min-h-[32vh] flex-col items-center justify-center gap-4 py-16 ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="vf-spinner" aria-hidden />
      <p className="text-sm text-[#666666]">{label}</p>
    </div>
  );
}

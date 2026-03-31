'use client';

interface Step {
  id: string;
  label: string;
}

interface QuestionnaireStepperProps {
  steps: Step[];
  currentIndex: number;
  onStepClick?: (index: number) => void;
}

export function QuestionnaireStepper({ steps, currentIndex, onStepClick }: QuestionnaireStepperProps) {
  return (
    <div className="mt-6 rounded-2xl border border-[#e8ecf2] bg-white/90 p-3 shadow-sm backdrop-blur-sm md:p-4">
      <p className="mb-3 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1E5F8E]/80">
        Steps
      </p>
      <div className="flex flex-wrap items-stretch justify-center gap-2">
        {steps.map((step, i) => {
          const done = i < currentIndex;
          const active = i === currentIndex;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onStepClick?.(i)}
              className={`flex min-w-[5.5rem] max-w-[10rem] flex-1 flex-col items-center rounded-xl px-2 py-3 text-center transition-all md:min-w-0 md:max-w-none ${
                active
                  ? 'bg-gradient-to-b from-[#1E5F8E] to-[#0F4C75] text-white shadow-md ring-2 ring-[#F2D016]/35'
                  : done
                    ? 'bg-[#e8f4fc] text-[#1E5F8E] ring-1 ring-[#1E5F8E]/20 hover:brightness-[0.98]'
                    : 'bg-[#f4f5f7] text-[#777777] hover:bg-[#eceef2]'
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                  active ? 'bg-white/20 text-white' : done ? 'bg-[#1E5F8E] text-white' : 'bg-white text-[#999]'
                }`}
              >
                {i + 1}
              </span>
              <span className="mt-1 line-clamp-2 text-[10px] font-medium leading-tight md:text-xs">{step.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

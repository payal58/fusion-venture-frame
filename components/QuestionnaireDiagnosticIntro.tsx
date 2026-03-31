'use client';

import Link from 'next/link';

type Props = {
  title?: string;
  intakeAnswered: number;
  intakeTotal: number;
  submitted: boolean;
};

export function QuestionnaireDiagnosticIntro({
  title = 'Diagnostic Questionnaire',
  intakeAnswered,
  intakeTotal,
  submitted,
}: Props) {
  const pct = intakeTotal > 0 ? Math.round((intakeAnswered / intakeTotal) * 100) : 0;
  const status =
    submitted ? 'Submitted' : intakeAnswered === 0 ? 'Not started' : intakeAnswered >= intakeTotal ? 'Intake complete' : 'In progress';

  return (
    <div className="mb-10 space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-[#0a3b5c]/20 shadow-lg">
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#062C4A]/95 via-[#1E5F8E]/90 to-[#0F4C75]/95"
          aria-hidden
        />
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_80%_20%,rgba(242,208,22,0.12),transparent)]"
          aria-hidden
        />
        <div className="relative px-6 py-10 md:px-10 md:py-12">
          <span className="inline-flex rounded-full bg-[#F2D016] px-3 py-1 text-xs font-bold uppercase text-[#062C4A]">
            Strategy phase
          </span>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-white md:text-3xl">{title}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 md:text-base">
            Validate your vision with structured intake, adaptive follow-ups, and business context — then unlock your stage,
            checklist, and roadmap.
          </p>
        </div>
      </div>

      <div className="vf-card-interactive grid gap-6 p-6 md:grid-cols-2 md:p-8">
        <div>
          <h3 className="text-lg font-bold text-[#062C4A]">Evaluate your venture</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#555555]">
            Answer five core questions, add optional business context, generate tailored AI follow-ups, and submit. Your
            results power personalized tasks and roadmap milestones.
          </p>
          <Link
            href="/questionnaire/assessment"
            className="vf-btn-primary mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm"
          >
            Start assessment
            <span aria-hidden>→</span>
          </Link>
        </div>
        <div className="rounded-xl border border-[#e8ecf2] bg-[#f8fafc] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#062C4A]">Progress</span>
            <span className="text-[#888888]">{pct}%</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#e0e4ea]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1E5F8E] via-[#2a7ab8] to-[#F2D016] transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-[#666666]">
            Status: <span className="font-semibold text-[#062C4A]">{status}</span>
          </p>
          <p className="mt-1 text-xs text-[#888888]">Est. time: 12–15 minutes (including follow-ups)</p>
        </div>
      </div>

      <div>
        <h3 className="mb-4 text-lg font-bold text-[#062C4A]">What we&apos;ll cover</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { t: 'Problem clarity', d: 'How well you understand the customer problem and urgency.' },
            { t: 'Market validation', d: 'Signals and evidence that demand exists.' },
            { t: 'Execution readiness', d: 'Team, traction, and constraints in context.' },
            { t: 'Strategic fit', d: 'How your model and stage line up with next steps.' },
          ].map((item) => (
            <div key={item.t} className="vf-card-interactive p-5">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-[#e8f4fc] text-[#1E5F8E]">
                ✓
              </div>
              <p className="font-semibold text-[#062C4A]">{item.t}</p>
              <p className="mt-1 text-sm text-[#666666]">{item.d}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-[#1E5F8E]/35 bg-[#f4f6f9]/80 px-4 py-6 text-center">
        <p className="text-sm font-medium text-[#062C4A]">Have questions before you begin?</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-sm">
          <Link href="/resources" className="font-semibold text-[#1E5F8E] hover:underline">
            Resources
          </Link>
          <span className="text-[#ccc]">|</span>
          <a href="mailto:support@ventureframe.local" className="font-semibold text-[#1E5F8E] hover:underline">
            Contact support
          </a>
        </div>
      </div>
    </div>
  );
}

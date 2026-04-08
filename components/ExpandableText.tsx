'use client';

import { useState } from 'react';

type ExpandableTextProps = {
  text: string;
  className?: string;
  maxChars?: number;
  label?: string;
};

/** Truncates long dashboard copy with a modal to read the full text. */
export function ExpandableText({ text, className = '', maxChars = 180, label = 'Read full text' }: ExpandableTextProps) {
  const [open, setOpen] = useState(false);
  const trimmed = text.trim();
  if (!trimmed) return null;
  const needsModal = trimmed.length > maxChars;
  const preview = needsModal ? `${trimmed.slice(0, maxChars).trim()}…` : trimmed;

  return (
    <>
      <p className={className}>{preview}</p>
      {needsModal && (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-1 text-xs font-semibold text-[#1E5F8E] hover:underline"
          >
            {label}
          </button>
          {open && (
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
              role="dialog"
              aria-modal="true"
              aria-label={label}
              onClick={() => setOpen(false)}
            >
              <div
                className="max-h-[min(80vh,560px)] w-full max-w-lg overflow-auto rounded-2xl border border-[#e8ecf2] bg-white p-6 shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-[#062C4A]">Full text</p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-2 py-1 text-lg leading-none text-[#888888] hover:bg-[#f4f6f9]"
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-[#333333]">{trimmed}</p>
                <button type="button" onClick={() => setOpen(false)} className="vf-btn-outline mt-6 w-full justify-center">
                  Close
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { formatApiError } from '@/lib/client-api-error';
import { BMC_BLOCKS, emptyBmcBlocks, type BmcBlockKey } from '@/lib/bmc';
import { LoadingState } from '@/components/LoadingState';
import { Markdown } from '@/components/Markdown';

type FeedbackSnap = { at: string; feedback: string; blocks: Record<string, string> };

type CanvasRow = {
  id?: string;
  blocks: Record<string, string>;
  ai_feedback: string | null;
  ai_feedback_at: string | null;
  feedback_snapshots?: FeedbackSnap[] | null;
};

function BlockEditor({
  title,
  hint,
  value,
  onChange,
  highlight,
  className,
}: {
  title: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex min-h-[140px] flex-col rounded-2xl border bg-white p-4 shadow-sm transition ${
        highlight
          ? 'border-dashed border-[#F2D016] bg-[#FFFBF0] ring-2 ring-[#F2D016]/30'
          : 'border-[#e8ecf2]'
      } ${className ?? ''}`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-[#062C4A]">{title}</h3>
        {highlight ? (
          <span className="shrink-0 rounded-full bg-[#F2D016] px-2 py-0.5 text-[10px] font-bold uppercase text-[#062C4A]">
            Core
          </span>
        ) : null}
      </div>
      <p className="mb-2 text-xs text-[#888888]">{hint}</p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        className="vf-input min-h-[100px] flex-1 resize-y text-sm"
        placeholder="Add notes for this block…"
      />
    </div>
  );
}

export default function BusinessModelCanvasPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [canvas, setCanvas] = useState<CanvasRow | null>(null);
  const [blocks, setBlocks] = useState<Record<BmcBlockKey, string>>(emptyBmcBlocks());
  const [loadingCanvas, setLoadingCanvas] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocksRef = useRef(blocks);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const persist = useCallback(async (next: Record<BmcBlockKey, string>) => {
    const token = await getAccessToken();
    const res = await fetch('/api/canvas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token ?? '') },
      body: JSON.stringify({ blocks: next }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Could not save canvas.');
      return;
    }
    const data = await res.json();
    setCanvas((c) => (c ? { ...c, ...data } : data));
  }, [getAccessToken]);

  useEffect(() => {
    if (!user || profile?.role !== 'founder') return;
    (async () => {
      setLoadingCanvas(true);
      setError(null);
      setDirty(false);
      const token = await getAccessToken();
      const res = await fetch('/api/canvas', { headers: authHeaders(token ?? '') });
      setLoadingCanvas(false);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error ?? 'Could not load canvas.');
        return;
      }
      const data = await res.json();
      setCanvas(data);
      const merged = { ...emptyBmcBlocks(), ...(data.blocks as Record<string, string>) };
      setBlocks(merged);
    })();
  }, [user, profile?.role, getAccessToken]);

  useEffect(() => {
    if (!dirty || loadingCanvas) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSaving(true);
      void persist(blocksRef.current).finally(() => {
        setSaving(false);
        setDirty(false);
      });
    }, 650);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [blocks, dirty, loadingCanvas, persist]);

  const setBlock = (key: BmcBlockKey, v: string) => {
    setBlocks((prev) => ({ ...prev, [key]: v }));
    setDirty(true);
  };

  const runAi = async () => {
    setGenerating(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch('/api/canvas/ai-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token ?? '') },
      body: JSON.stringify({ blocks }),
    });
    setGenerating(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(formatApiError(data, 'Could not generate feedback.'));
      return;
    }
    setCanvas((c) =>
      c
        ? {
            ...c,
            ai_feedback: data.feedback,
            ai_feedback_at: data.ai_feedback_at ?? null,
            feedback_snapshots: Array.isArray(data.feedback_snapshots) ? data.feedback_snapshots : c.feedback_snapshots,
          }
        : c
    );
  };

  if (loading || !user) {
    return <LoadingState label="Loading…" />;
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  const b = (k: BmcBlockKey) => blocks[k] ?? '';

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-sky-100 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-900 ring-1 ring-sky-200">
              Strategy tool
            </span>
            <span className="text-xs font-semibold text-[var(--vf-muted)]">Strategy</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--vf-text)] md:text-3xl">Business Model Canvas</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--vf-muted)]">
            Map how you create, deliver, and capture value. AI feedback uses your assessment answers and My Notebook context.
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:justify-end lg:pt-2">
          <Link href="/questionnaire/context-history" className="vf-btn-outline px-4 py-2 text-sm">
            My Notebook
          </Link>
          <button
            type="button"
            disabled={generating}
            onClick={() => void runAi()}
            className="vf-btn-primary px-5 py-2 text-sm disabled:opacity-50"
          >
            {generating ? 'Generating…' : 'Get AI feedback'}
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
          {error}
        </p>
      )}

      {loadingCanvas ? (
        <LoadingState label="Loading canvas…" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">Blocks</p>
              {saving ? <span className="text-xs text-[#888888]">Saving…</span> : <span className="text-xs text-emerald-700">Saved</span>}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-5 lg:grid-rows-2">
              <BlockEditor
                title="Key partners"
                hint={BMC_BLOCKS[0].short}
                value={b('key_partners')}
                onChange={(v) => setBlock('key_partners', v)}
                className="min-h-[200px] lg:row-span-2"
              />
              <BlockEditor
                title="Key activities"
                hint={BMC_BLOCKS[1].short}
                value={b('key_activities')}
                onChange={(v) => setBlock('key_activities', v)}
                className="lg:col-start-2 lg:row-start-1"
              />
              <BlockEditor
                title="Value propositions"
                hint={BMC_BLOCKS[3].short}
                value={b('value_propositions')}
                onChange={(v) => setBlock('value_propositions', v)}
                highlight
                className="min-h-[220px] lg:col-start-3 lg:row-span-2"
              />
              <BlockEditor
                title="Customer relationships"
                hint={BMC_BLOCKS[4].short}
                value={b('customer_relationships')}
                onChange={(v) => setBlock('customer_relationships', v)}
                className="lg:col-start-4 lg:row-start-1"
              />
              <BlockEditor
                title="Customer segments"
                hint={BMC_BLOCKS[6].short}
                value={b('customer_segments')}
                onChange={(v) => setBlock('customer_segments', v)}
                className="min-h-[200px] lg:col-start-5 lg:row-span-2"
              />
              <BlockEditor
                title="Key resources"
                hint={BMC_BLOCKS[2].short}
                value={b('key_resources')}
                onChange={(v) => setBlock('key_resources', v)}
                className="lg:col-start-2 lg:row-start-2"
              />
              <BlockEditor
                title="Channels"
                hint={BMC_BLOCKS[5].short}
                value={b('channels')}
                onChange={(v) => setBlock('channels', v)}
                className="lg:col-start-4 lg:row-start-2"
              />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BlockEditor
                title="Cost structure"
                hint={BMC_BLOCKS[7].short}
                value={b('cost_structure')}
                onChange={(v) => setBlock('cost_structure', v)}
                className="min-h-[160px]"
              />
              <BlockEditor
                title="Revenue streams"
                hint={BMC_BLOCKS[8].short}
                value={b('revenue_streams')}
                onChange={(v) => setBlock('revenue_streams', v)}
                className="min-h-[160px]"
              />
            </div>
          </div>

          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5 shadow-sm">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2D016]/25 text-lg" aria-hidden>
                  ✶
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#062C4A]">AI feedback</h2>
                  <p className="text-xs text-[var(--vf-muted)]">Grounded in your canvas, assessment, and My Notebook.</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-[var(--vf-muted)]">
                Add notes in My Notebook from the dashboard—the more context, the more useful the feedback.
              </p>
              {canvas?.ai_feedback ? (
                <div className="mt-4 max-h-[min(70vh,520px)] overflow-auto rounded-xl bg-[var(--vf-surface-hover)] p-4 text-sm leading-relaxed text-[var(--vf-text)]">
                  <Markdown text={canvas.ai_feedback} className="prose prose-sm max-w-none" />
                  {canvas.ai_feedback_at && (
                    <p className="mt-3 text-xs text-[var(--vf-muted)]">
                      Generated {new Date(canvas.ai_feedback_at).toLocaleString()}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--vf-muted)]">Run “Get AI feedback” after you add a few blocks.</p>
              )}

              {Array.isArray(canvas?.feedback_snapshots) && canvas.feedback_snapshots.length > 1 ? (
                <div className="mt-6 border-t border-[var(--vf-border)] pt-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5F8E]">Previous feedback</p>
                  <ul className="mt-3 max-h-48 space-y-2 overflow-auto text-xs text-[var(--vf-muted)]">
                    {canvas.feedback_snapshots.slice(1).map((s, i) => (
                      <li key={`${s.at}-${i}`} className="rounded-lg border border-[var(--vf-border)] bg-[var(--card)] p-2">
                        <span className="font-semibold text-[var(--vf-text)]">{new Date(s.at).toLocaleString()}</span>
                        <p className="mt-1 line-clamp-3">{s.feedback}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-dashed border-[#1E5F8E]/35 bg-[#e8f4fc]/50 p-4 text-center text-sm text-[#555555]">
              <p className="font-medium text-[#062C4A]">Questions before you begin?</p>
              <p className="mt-1 text-xs">Use your checklist and roadmap alongside this canvas.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Link href="/resources" className="vf-btn-outline px-3 py-1.5 text-xs">
                  Resources
                </Link>
                <Link href="/tasks" className="vf-btn-outline px-3 py-1.5 text-xs">
                  Tasks
                </Link>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

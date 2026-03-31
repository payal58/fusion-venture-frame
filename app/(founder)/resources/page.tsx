'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import type { Resource } from '@/lib/types';

type ResourceWithRelevance = Resource & { relevance_score?: number };

type LibTab = 'library' | 'archives' | 'templates';

export default function ResourcesPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [resources, setResources] = useState<ResourceWithRelevance[]>([]);
  const [loadingResources, setLoadingResources] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [tab, setTab] = useState<LibTab>('library');

  const fetchResources = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/resources', { headers: authHeaders(token) });
    if (res.ok) {
      const data = await res.json();
      setResources(Array.isArray(data) ? (data as ResourceWithRelevance[]) : []);
    }
    setLoadingResources(false);
  }, [getAccessToken]);

  const openFile = useCallback(
    async (resourceId: string) => {
      setDownloadingId(resourceId);
      try {
        const token = await getAccessToken();
        const res = await fetch(`/api/resources/download?id=${resourceId}`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        if (data?.url) window.open(data.url, '_blank', 'noopener,noreferrer');
      } finally {
        setDownloadingId(null);
      }
    },
    [getAccessToken]
  );

  useEffect(() => {
    if (!user || profile?.role !== 'founder') return;
    fetchResources();
  }, [user, profile?.role, fetchResources]);

  if (loading) {
    return <LoadingState label="Loading resources…" />;
  }
  if (!user || profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex flex-col gap-4 border-b border-[#e8ecf2] pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1E5F8E]">Founder library</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#062C4A]">Resources</h1>
          <p className="mt-2 max-w-xl text-sm text-[#666666]">
            Curated documents, templates, and guides matched to your stage.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-[#f4f6f9] p-1">
          {(
            [
              { id: 'library' as const, label: 'Library' },
              { id: 'archives' as const, label: 'Archives' },
              { id: 'templates' as const, label: 'Templates' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === t.id ? 'bg-white text-[#062C4A] shadow-sm ring-1 ring-[#F2D016]/50' : 'text-[#666666] hover:text-[#062C4A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
        {tab !== 'library' ? (
          <div className="vf-card p-10 text-center">
            <p className="font-semibold text-[#062C4A]">{tab === 'archives' ? 'Archives' : 'Templates'}</p>
            <p className="mt-2 text-sm text-[#666666]">
              {tab === 'archives'
                ? 'Saved versions of resources will appear here.'
                : 'Reusable templates for pitches, cap tables, and more — coming soon.'}
            </p>
          </div>
        ) : loadingResources ? (
          <LoadingState label="Fetching resources…" className="min-h-[16vh] py-8" />
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#062C4A]">Library</h2>
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#888888]">
                {resources.length} items
              </span>
            </div>
            <p className="mb-4 text-sm text-[#666666]">
              Access curated documents, legal references, and strategic guides. Open files securely in a new tab.
            </p>
            {Object.entries(
              resources.reduce((acc, r) => {
                const category = ((r as { category?: string | null }).category ?? 'General') as string;
                if (!acc[category]) acc[category] = [];
                acc[category].push(r);
                return acc;
              }, {} as Record<string, ResourceWithRelevance[]>)
            ).map(([category, list]) => (
              <section key={category} className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#1E5F8E]">{category}</h2>
                {list.map((r) => (
                  <div key={r.id} className="vf-card-interactive grid gap-3 p-5 sm:grid-cols-[auto,1fr,auto] sm:items-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#e8f4fc] text-xs font-bold text-[#1E5F8E]">
                      {r.type === 'file' ? 'PDF' : 'LINK'}
                    </div>
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#062C4A]">{r.title}</p>
                      {typeof r.relevance_score === 'number' && (
                        <span className="rounded-full bg-[#e8f4fc] px-2 py-0.5 text-xs font-semibold text-[#1E5F8E]">
                          Relevance {Math.round(r.relevance_score)}
                        </span>
                      )}
                    </div>
                    {r.description && <p className="mt-1.5 text-sm leading-relaxed text-[#666666]">{r.description}</p>}
                    <p className="mt-2 text-xs font-medium uppercase tracking-wide text-[#888888]">
                      {r.stage ? `Stage: ${r.stage.replace('_', ' ')}` : 'All stages'}
                    </p>
                    {Array.isArray((r as { tags?: unknown }).tags) && ((r as { tags?: string[] }).tags ?? []).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {((r as { tags?: string[] }).tags ?? []).slice(0, 6).map((tag) => (
                          <span key={`${r.id}-${tag}`} className="rounded-full bg-[#f4f6f9] px-2 py-0.5 text-xs text-[#555555]">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {r.type === 'link' && r.url && (
                      <a
                        className="mt-3 inline-flex font-semibold text-[#1E5F8E] underline-offset-4 hover:underline"
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open link →
                      </a>
                    )}
                    {r.type === 'file' && r.file_name && (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <p className="text-sm text-[#333333]">File: {r.file_name}</p>
                        <button
                          type="button"
                          onClick={() => openFile(r.id)}
                          disabled={downloadingId === r.id}
                          className="vf-btn-primary py-2 text-sm disabled:opacity-60"
                        >
                          {downloadingId === r.id ? 'Opening…' : 'Open'}
                        </button>
                      </div>
                    )}
                    </div>
                  </div>
                ))}
              </section>
            ))}
            {resources.length === 0 && (
              <div className="vf-card p-8 text-center">
                <p className="text-[#666666]">No resources yet for your view. Check back soon.</p>
              </div>
            )}
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <div className="relative overflow-hidden rounded-2xl border border-[#0a3b5c]/25 bg-gradient-to-br from-[#062C4A] to-[#1E5F8E] p-6 text-white shadow-lg">
                <div className="pointer-events-none absolute bottom-0 right-0 h-24 w-32 opacity-20" aria-hidden>
                  <svg viewBox="0 0 120 80" className="h-full w-full text-[#F2D016]">
                    <path fill="currentColor" d="M0 60 L30 40 L60 55 L90 25 L120 45 L120 80 L0 80 Z" />
                  </svg>
                </div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F2D016]/95">Featured</p>
                <h3 className="mt-2 text-lg font-bold">Mastering the pitch</h3>
                <p className="mt-2 text-sm text-white/88">Short video series on narrative, traction slides, and Q&A.</p>
                <button
                  type="button"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#F2D016] px-4 py-2 text-sm font-bold text-[#062C4A] hover:bg-[#e6c412]"
                >
                  <span aria-hidden>▶</span> Watch series
                </button>
              </div>
              <div className="rounded-2xl border border-[#e8ecf2] bg-[#f4f6f9] p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2D016]/25 text-lg" aria-hidden>
                  💡
                </div>
                <h3 className="mt-3 text-lg font-bold text-[#062C4A]">Resource request</h3>
                <p className="mt-2 text-sm text-[#666666]">Can&apos;t find a template? Tell us what you need.</p>
                <a href="mailto:support@ventureframe.local" className="mt-4 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline">
                  Submit request →
                </a>
              </div>
            </div>
          </>
        )}
        </div>
        <aside className="space-y-4 lg:col-span-4">
          <div className="vf-card-interactive p-5">
            <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-[#1E5F8E]">How to use this library</h3>
            <ul className="mt-3 space-y-3 text-sm text-[#555555]">
              {[
                'Browse by category and relevance for your stage.',
                'Open files in a new tab; downloads use a short-lived secure link.',
                'Revisit after major questionnaire or checklist updates.',
              ].map((line, i) => (
                <li key={line} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#062C4A] text-xs font-bold text-[#F2D016]">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-[#0a3b5c]/30 bg-gradient-to-br from-[#062C4A] to-[#0F4C75] p-5 text-white shadow-lg">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#F2D016]">Next steps</p>
            <p className="mt-2 text-sm text-white/90">Ship evidence on tasks and revisit resources as your stage updates.</p>
            <div className="mt-4 flex flex-col gap-2">
              <Link href="/tasks" className="vf-btn-primary w-full justify-center py-2.5 text-sm text-center">
                Open checklist
              </Link>
              <Link href="/roadmap" className="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-white/15">
                View roadmap
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-5">
            <p className="text-sm font-semibold text-[#062C4A]">Need help?</p>
            <p className="mt-2 text-sm text-[#555555]">Book time with the Fusion network for office hours and pitch feedback.</p>
            <a href="mailto:support@ventureframe.local" className="mt-3 inline-flex text-sm font-semibold text-[#1E5F8E] hover:underline">
              Schedule an office hour →
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

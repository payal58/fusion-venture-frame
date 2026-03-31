'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { LoadingState } from '@/components/LoadingState';
import type { BusinessStageName, Resource } from '@/lib/types';

const STAGES: { label: string; value: BusinessStageName | '' }[] = [
  { label: 'All stages', value: '' },
  { label: 'Idea', value: 'idea' },
  { label: 'Validation', value: 'validation' },
  { label: 'Early revenue', value: 'early_revenue' },
  { label: 'Growth', value: 'growth' },
];

const CATEGORIES = [
  'Funding',
  'Go-to-market',
  'Product',
  'Operations',
  'Legal',
  'Hiring',
  'Finance',
  'Technology',
  'General',
];

type TabKey = 'all' | 'file' | 'link';

export default function AdminResourcesPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [resources, setResources] = useState<Resource[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [stage, setStage] = useState<BusinessStageName | ''>('');
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [type, setType] = useState<'file' | 'link'>('file');
  const [category, setCategory] = useState('General');
  const [tagsInput, setTagsInput] = useState('');
  const [industriesInput, setIndustriesInput] = useState('');
  const [tab, setTab] = useState<TabKey>('all');
  const [query, setQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/resources?all=1', { headers: authHeaders(token) });
    if (!res.ok) return;
    const data = await res.json();
    setResources(Array.isArray(data) ? data : []);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user, load]);

  const stats = useMemo(() => {
    const files = resources.filter((r) => r.type === 'file').length;
    const links = resources.filter((r) => r.type === 'link').length;
    const cats = new Set(resources.map((r) => (r.category as string) || 'General')).size;
    return { total: resources.length, files, links, categories: cats };
  }, [resources]);

  const filtered = useMemo(() => {
    let list = resources;
    if (tab === 'file') list = list.filter((r) => r.type === 'file');
    if (tab === 'link') list = list.filter((r) => r.type === 'link');
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          (r.description && r.description.toLowerCase().includes(q)) ||
          (r.category && String(r.category).toLowerCase().includes(q))
      );
    }
    return list;
  }, [resources, tab, query]);

  const onSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setError(null);
      if (!title.trim()) return;
      setBusy(true);
      try {
        let created: Resource | null = null;
        if (type === 'file') {
          if (!file) {
            setError('Please choose a file.');
            return;
          }
          const ext = file.name.split('.').pop() || 'bin';
          const path = `resources/${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('resources')
            .upload(path, file, { contentType: file.type, upsert: false });
          if (uploadError) {
            setError(uploadError.message);
            return;
          }
          const token = await getAccessToken();
          const res = await fetch('/api/resources', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
            body: JSON.stringify({
              type: 'file',
              title: title.trim(),
              description: description.trim() || null,
              stage: stage || null,
              category,
              tags: tagsInput
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              industries: industriesInput
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              storage_bucket: 'resources',
              storage_path: path,
              file_name: file.name,
              mime_type: file.type || null,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data?.error || 'Failed to save resource.');
            return;
          }
          created = data;
        } else {
          if (!linkUrl.trim()) {
            setError('Please enter a URL.');
            return;
          }
          const token = await getAccessToken();
          const res = await fetch('/api/resources', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
            body: JSON.stringify({
              type: 'link',
              title: title.trim(),
              description: description.trim() || null,
              stage: stage || null,
              category,
              tags: tagsInput
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              industries: industriesInput
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              url: linkUrl.trim(),
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data?.error || 'Failed to save resource.');
            return;
          }
          created = data;
        }

        if (created) {
          setResources((prev) => [created!, ...prev]);
          setTitle('');
          setDescription('');
          setStage('');
          setFile(null);
          setLinkUrl('');
          setCategory('General');
          setTagsInput('');
          setIndustriesInput('');
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      } finally {
        setBusy(false);
      }
    },
    [category, description, file, getAccessToken, industriesInput, linkUrl, stage, tagsInput, title, type]
  );

  const onDropFile = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setType('file');
      setFile(f);
    }
  }, []);

  if (loading) {
    return (
      <div className="w-full py-8">
        <LoadingState label="Loading resources…" />
      </div>
    );
  }
  if (!user || profile?.role !== 'admin') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-col gap-4 border-b border-[#e8ecf2] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef]">
              Admin
            </span>
            <span className="text-xs font-semibold text-[#888888]">Content library</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Resource management</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#666666]">
            Upload files or add links. Stage and category tags help founders see the right material at the right time.
          </p>
        </div>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total resources', value: stats.total },
          { label: 'Files', value: stats.files },
          { label: 'Links', value: stats.links },
          { label: 'Categories in use', value: stats.categories },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-[#e8ecf2] bg-white p-4 shadow-[0_4px_20px_rgba(6,44,74,0.05)]"
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#888888]">{s.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#062C4A]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <div className="vf-card p-5 md:p-6">
            <h2 className="text-sm font-bold text-[#062C4A]">Add resource</h2>
            <p className="mt-1 text-xs text-[#888888]">Publish a file or external link to the founder library.</p>

            <form onSubmit={onSubmit} className="mt-5 space-y-4">
              <div className="inline-flex rounded-xl bg-[#f4f6f9] p-1 ring-1 ring-[#e8ecf2]">
                <button
                  type="button"
                  onClick={() => setType('file')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    type === 'file' ? 'bg-white text-[#062C4A] shadow-sm' : 'text-[#666666] hover:text-[#062C4A]'
                  }`}
                >
                  File
                </button>
                <button
                  type="button"
                  onClick={() => setType('link')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    type === 'link' ? 'bg-white text-[#062C4A] shadow-sm' : 'text-[#666666] hover:text-[#062C4A]'
                  }`}
                >
                  Link
                </button>
              </div>

              {type === 'file' ? (
                <div
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDropFile}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors ${
                    dragOver
                      ? 'border-[#1E5F8E] bg-[#e8f4fc]/60'
                      : 'border-[#d0d7e0] bg-[#fafbfc] hover:border-[#1E5F8E]/50'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#062C4A]">Drop a file here</p>
                  <p className="mt-1 text-xs text-[#888888]">or click to browse — PDF, DOC, images</p>
                  {file && <p className="mt-3 truncate text-xs font-medium text-[#1E5F8E]">{file.name}</p>}
                  <input
                    id="res-file"
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              ) : null}

              <div>
                <label className="vf-label" htmlFor="res-title">
                  Title
                </label>
                <input
                  id="res-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Resource title"
                  className="vf-input mt-1.5"
                />
              </div>
              <div>
                <label className="vf-label" htmlFor="res-desc">
                  Description
                </label>
                <textarea
                  id="res-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary for founders"
                  rows={3}
                  className="vf-input mt-1.5 min-h-[5rem] resize-y"
                />
              </div>
              <div>
                <label className="vf-label" htmlFor="res-category">
                  Category
                </label>
                <select
                  id="res-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="vf-input mt-1.5"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="vf-label" htmlFor="res-tags">
                  Tags (comma-separated)
                </label>
                <input
                  id="res-tags"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="saas, b2b, sales"
                  className="vf-input mt-1.5"
                />
              </div>
              <div>
                <label className="vf-label" htmlFor="res-industries">
                  Industries (comma-separated)
                </label>
                <input
                  id="res-industries"
                  value={industriesInput}
                  onChange={(e) => setIndustriesInput(e.target.value)}
                  placeholder="healthtech, fintech"
                  className="vf-input mt-1.5"
                />
              </div>
              <div>
                <label className="vf-label" htmlFor="res-stage">
                  Stage
                </label>
                <select
                  id="res-stage"
                  value={stage}
                  onChange={(e) => setStage((e.target.value as BusinessStageName | '') || '')}
                  className="vf-input mt-1.5"
                >
                  {STAGES.map((s) => (
                    <option key={s.label} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              {type === 'link' ? (
                <div>
                  <label className="vf-label" htmlFor="res-url">
                    URL
                  </label>
                  <input
                    id="res-url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="vf-input mt-1.5"
                  />
                </div>
              ) : null}
              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="vf-btn-primary w-full py-2.5">
                {busy ? 'Saving…' : 'Publish to library'}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="vf-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#e8ecf2] bg-[#fafbfc] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1 rounded-xl bg-[#eef1f5] p-1">
                {(
                  [
                    ['all', 'All'],
                    ['file', 'Files'],
                    ['link', 'Links'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${
                      tab === k ? 'bg-white text-[#062C4A] shadow-sm' : 'text-[#666666] hover:text-[#062C4A]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter library…"
                className="vf-input max-w-xs py-2 text-sm"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e8ecf2] text-xs font-bold uppercase tracking-wide text-[#888888]">
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b border-[#f0f2f5] transition-colors hover:bg-[#fafbfc]">
                      <td className="max-w-[14rem] px-4 py-3">
                        <p className="truncate font-semibold text-[#062C4A]">{r.title}</p>
                        {r.url && (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 block truncate text-xs text-[#1E5F8E] hover:underline"
                          >
                            {r.url}
                          </a>
                        )}
                        {r.file_name && <p className="mt-0.5 truncate text-xs text-[#888888]">{r.file_name}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full bg-[#e8f4fc] px-2 py-0.5 text-xs font-semibold text-[#062C4A] ring-1 ring-[#c5dcef]">
                          {r.type === 'file' ? 'File' : 'Link'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#555555]">
                        {r.stage ? r.stage.replace('_', ' ') : 'All'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#555555]">
                        {(r.category as string) || 'General'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#888888]">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <p className="px-4 py-12 text-center text-sm text-[#888888]">No resources match this filter.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

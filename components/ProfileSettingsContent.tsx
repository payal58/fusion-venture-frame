'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';

const DEGREES = [
  { value: '', label: 'Select…' },
  { value: 'undergraduate', label: 'Undergraduate' },
  { value: 'graduate', label: 'Graduate (masters)' },
  { value: 'doctoral', label: 'Doctoral' },
  { value: 'other', label: 'Other' },
];

const SKILL_OPTS = ['tech', 'marketing', 'finance'] as const;

export function ProfileSettingsContent() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [fullName, setFullName] = useState('');
  const [faculty, setFaculty] = useState('');
  const [program, setProgram] = useState('');
  const [degreeLevel, setDegreeLevel] = useState('');
  const [pastStartups, setPastStartups] = useState<string>('');
  const [skills, setSkills] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/profile', { headers: authHeaders(token) });
    if (!res.ok) return;
    const p = await res.json();
    setFullName(p.full_name ?? '');
    setFaculty(p.faculty ?? '');
    setProgram(p.program ?? '');
    setDegreeLevel(p.degree_level ?? '');
    setPastStartups(p.past_startups_count != null ? String(p.past_startups_count) : '');
    setSkills(Array.isArray(p.skills) ? p.skills : []);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user, load]);

  const toggleSkill = (s: string) => {
    setSkills((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    const token = await getAccessToken();
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({
        full_name: fullName.trim() || null,
        faculty: faculty.trim() || null,
        program: program.trim() || null,
        degree_level: degreeLevel || null,
        past_startups_count: pastStartups.trim() === '' ? null : Number(pastStartups),
        skills,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j?.error || 'Save failed');
      return;
    }
    setSaved(true);
    load();
  };

  if (loading) return <LoadingState label="Loading profile…" />;
  if (!user) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }

  const isFounder = profile?.role === 'founder';

  return (
    <div className="w-full">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-[#062C4A]">Profile</h2>
        <p className="mt-1 text-sm text-[#666666]">Your account details and segmentation fields for programs and insights.</p>
      </div>

      <div className="vf-card space-y-5 p-6">
        <div>
          <label className="vf-label" htmlFor="email">
            Email
          </label>
          <input id="email" value={user.email ?? ''} disabled className="vf-input mt-1.5 opacity-80" />
        </div>

        <div>
          <label className="vf-label" htmlFor="name">
            Full name
          </label>
          <input
            id="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="vf-input mt-1.5"
            placeholder="Your name"
          />
        </div>

        {isFounder && (
          <>
            <div>
              <label className="vf-label" htmlFor="faculty">
                Faculty
              </label>
              <input
                id="faculty"
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                className="vf-input mt-1.5"
                placeholder="e.g. Engineering, Business"
              />
            </div>
            <div>
              <label className="vf-label" htmlFor="program">
                Program
              </label>
              <input
                id="program"
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                className="vf-input mt-1.5"
                placeholder="Major or specialization"
              />
            </div>
            <div>
              <label className="vf-label" htmlFor="deg">
                Degree level
              </label>
              <select id="deg" value={degreeLevel} onChange={(e) => setDegreeLevel(e.target.value)} className="vf-input mt-1.5">
                {DEGREES.map((d) => (
                  <option key={d.value || 'empty'} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="vf-label" htmlFor="ps">
                Number of past startups
              </label>
              <input
                id="ps"
                type="number"
                min={0}
                value={pastStartups}
                onChange={(e) => setPastStartups(e.target.value)}
                className="vf-input mt-1.5"
              />
            </div>
            <div>
              <p className="vf-label">Skills</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {SKILL_OPTS.map((s) => (
                  <label key={s} className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#062C4A]">
                    <input
                      type="checkbox"
                      checked={skills.includes(s)}
                      onChange={() => toggleSkill(s)}
                      className="h-4 w-4 rounded border-[#dde3ea]"
                    />
                    {s}
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-100">
            Saved.
          </p>
        )}

        <div className="flex justify-end">
          <button type="button" onClick={save} disabled={saving} className="vf-btn-primary px-6 py-2.5 text-sm disabled:opacity-50">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

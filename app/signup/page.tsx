'use client';

import { FormEvent, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [faculty, setFaculty] = useState('');
  const [startupIdea, setStartupIdea] = useState<'yes' | 'no' | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (startupIdea === '') {
      setError('Please indicate whether you have a startup idea.');
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            faculty: faculty.trim() || undefined,
            startup_idea_status: startupIdea === 'yes' ? 'true' : 'false',
          },
        },
      });
      setLoading(false);

      if (error) {
        setError(error.message);
        return;
      }

      setMessage('Account created successfully. Redirecting...');
      router.push('/dashboard');
    } catch (err) {
      console.error('Signup failed', err);
      setLoading(false);
      setError('Sign up failed. Please check your connection and Supabase configuration.');
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12">
      <div className="vf-card w-full max-w-md overflow-hidden p-8 shadow-[var(--vf-shadow-lg)]">
        <div className="mx-auto mb-2 inline-flex h-1 w-12 rounded-full bg-gradient-to-r from-[#F2D016] to-[#1E5F8E]" />
        <div className="flex flex-col items-center">
          <Image
            src="/fusion-logo.png"
            alt="Fusion Entrepreneurship & Leadership Network"
            width={220}
            height={60}
            className="h-auto w-48"
            priority
          />
        </div>

        <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-[#062C4A]">Create your account</h1>
        <p className="mt-1 text-center text-sm text-[#666666]">Start building your next venture today.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label className="vf-label" htmlFor="fullName">
              Full name
            </label>
            <input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="vf-input mt-1.5"
              placeholder="Alex Rivera"
              autoComplete="name"
            />
          </div>

          <div>
            <label className="vf-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="vf-input mt-1.5"
              placeholder="you@university.edu"
              autoComplete="email"
            />
            <p className="mt-1 text-xs text-[#888888]">University email preferred for verification and programs.</p>
          </div>

          <div>
            <label className="vf-label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="vf-input mt-1.5"
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label className="vf-label" htmlFor="confirmPassword">
              Confirm password
            </label>
            <input
              id="confirmPassword"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="vf-input mt-1.5"
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label className="vf-label" htmlFor="faculty">
              Faculty
            </label>
            <input
              id="faculty"
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              className="vf-input mt-1.5"
              placeholder="e.g. Engineering, Business, Arts"
            />
            <p className="mt-1 text-xs text-[#888888]">Used to segment founders by academic domain.</p>
          </div>

          <div>
            <p className="vf-label">Do you have a startup idea?</p>
            <div className="mt-2 flex gap-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#062C4A]">
                <input
                  type="radio"
                  name="startupIdea"
                  checked={startupIdea === 'yes'}
                  onChange={() => setStartupIdea('yes')}
                  className="h-4 w-4"
                />
                Yes
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#062C4A]">
                <input
                  type="radio"
                  name="startupIdea"
                  checked={startupIdea === 'no'}
                  onChange={() => setStartupIdea('no')}
                  className="h-4 w-4"
                />
                No
              </label>
            </div>
            <p className="mt-1 text-xs text-[#888888]">Helps separate explorers vs builders.</p>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-100" role="status">
              {message}
            </p>
          )}

          <button type="submit" disabled={loading} className="vf-btn-primary mt-2 w-full py-3 text-base">
            {loading ? 'Creating account…' : 'Sign up'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#666666]">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[#1E5F8E] underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

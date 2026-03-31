'use client';

import { FormEvent, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setError(error.message);
        setLoading(false);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: session.access_token }),
        });
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user?.id)
        .single();

      setLoading(false);

      if (profile?.role === 'consultant') router.push('/consultant/dashboard');
      else if (profile?.role === 'admin') router.push('/admin');
      else router.push('/dashboard');
    } catch (err) {
      console.error('Login failed', err);
      setLoading(false);
      setError('Login failed. Please check your connection and Supabase configuration.');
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

        <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-[#062C4A]">Welcome back</h1>
        <p className="mt-1 text-center text-sm text-[#666666]">Sign in to continue your startup journey.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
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
              placeholder="name@company.com"
              autoComplete="email"
            />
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
              autoComplete="current-password"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100" role="alert">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="vf-btn-primary mt-2 w-full py-3 text-base">
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#666666]">
          New here?{' '}
          <Link href="/signup" className="font-semibold text-[#1E5F8E] underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

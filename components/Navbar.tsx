'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useOptionalSidebarCollapse } from '@/components/SidebarCollapseContext';

const navBgDark = '#062C4A';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, loading } = useAuth();
  const sc = useOptionalSidebarCollapse();
  const [menuOpen, setMenuOpen] = React.useState(false);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const showSidebarToggle =
    Boolean(sc) &&
    Boolean(user) &&
    (role === 'founder' || role === 'admin') &&
    pathname !== '/' &&
    pathname !== '/login' &&
    pathname !== '/signup' &&
    !pathname.startsWith('/consultant');

  const lightAppShell =
    Boolean(user) &&
    (role === 'founder' || role === 'admin') &&
    pathname !== '/' &&
    pathname !== '/login' &&
    pathname !== '/signup' &&
    !pathname.startsWith('/consultant');

  const settingsHref = role === 'admin' ? '/admin/settings' : '/settings';

  return (
    <nav
      className={
        lightAppShell
          ? 'sticky top-0 z-50 flex h-14 items-center justify-between gap-3 border-b border-[#e8ecf2] bg-white px-4 shadow-[0_1px_0_rgba(6,44,74,0.04)] md:px-6'
          : 'sticky top-0 z-50 flex h-14 items-center justify-between gap-3 border-b border-white/10 px-4 shadow-[0_4px_24px_rgba(0,0,0,0.12)] backdrop-blur-md md:px-6'
      }
      style={lightAppShell ? undefined : { backgroundColor: `${navBgDark}f2` }}
    >
      <div className="flex min-w-0 items-center gap-3">
        {showSidebarToggle && sc ? (
          <button
            type="button"
            onClick={() => sc.toggle()}
            className={
              lightAppShell
                ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#dde3ea] bg-[#f8fafc] text-lg font-bold leading-none text-[#062C4A] hover:bg-[#eef1f5]'
                : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-lg font-bold leading-none text-[#F2D016] hover:bg-white/20'
            }
            aria-expanded={!sc.collapsed}
            aria-label={sc.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sc.collapsed ? 'Show sidebar' : 'Hide sidebar'}
          >
            {sc.collapsed ? '☰' : '⟨'}
          </button>
        ) : null}
        <Link
          href="/"
          className={
            lightAppShell
              ? 'flex shrink-0 items-center rounded-lg bg-white py-1 pl-1 pr-2 ring-1 ring-[#e8ecf2] transition-transform hover:scale-[1.02]'
              : 'flex shrink-0 items-center rounded-lg bg-white px-2 py-1 shadow-sm ring-1 ring-white/30 transition-transform hover:scale-[1.02]'
          }
          aria-label="VentureFrame home"
        >
          <Image
            src="/fusion-logo.png"
            alt="Fusion Entrepreneurship & Leadership Network"
            width={140}
            height={40}
            className="h-8 w-auto object-contain"
            priority
          />
        </Link>
        {user ? (
          <div className="hidden min-w-0 flex-1 items-center md:flex">
            <div
              className={
                lightAppShell
                  ? 'flex w-full max-w-xl items-center gap-2 rounded-xl border border-[#e8ecf2] bg-[#f4f6f9] px-3 py-2 text-[#062C4A]'
                  : 'flex w-full max-w-xl items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white/85'
              }
            >
              <span className="text-sm opacity-60" aria-hidden>
                ⌕
              </span>
              <input
                placeholder={
                  role === 'admin' ? 'Search founders, submissions, resources…' : 'Search tasks, resources…'
                }
                className={
                  lightAppShell
                    ? 'w-full bg-transparent text-sm text-[#062C4A] placeholder:text-[#888888] focus:outline-none'
                    : 'w-full bg-transparent text-sm text-white placeholder:text-white/50 focus:outline-none'
                }
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2">
        {loading ? null : user ? (
          <>
            <button
              type="button"
              className={
                lightAppShell
                  ? 'hidden h-9 w-9 items-center justify-center rounded-lg border border-[#e8ecf2] bg-white text-[#062C4A]/80 hover:bg-[#f8fafc] md:flex'
                  : 'hidden h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white/85 hover:bg-white/20 md:flex'
              }
              aria-label="Notifications"
              title="Notifications"
            >
              🔔
            </button>
            <button
              type="button"
              className={
                lightAppShell
                  ? 'hidden h-9 w-9 items-center justify-center rounded-lg border border-[#e8ecf2] bg-white text-[#062C4A]/80 hover:bg-[#f8fafc] md:flex'
                  : 'hidden h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white/85 hover:bg-white/20 md:flex'
              }
              aria-label="Settings"
              title="Settings"
              onClick={() => router.push(settingsHref)}
            >
              ⚙
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className={
                  lightAppShell
                    ? 'flex items-center gap-2 rounded-xl border border-[#e8ecf2] bg-white px-3 py-2 text-sm font-semibold text-[#062C4A] hover:bg-[#f8fafc]'
                    : 'flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/20'
                }
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F2D016] text-xs font-bold text-[#062C4A]">
                  {(user.email?.[0] ?? 'U').toUpperCase()}
                </span>
                <span className="hidden max-w-[10rem] truncate md:inline">{user.email ?? 'Account'}</span>
                <span aria-hidden>▾</span>
              </button>
              {menuOpen ? (
                <div
                  className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-[#e8ecf2] bg-white shadow-xl"
                  role="menu"
                >
                  <Link
                    href={settingsHref}
                    className="block px-4 py-3 text-sm font-semibold text-[#062C4A] hover:bg-[#f8fafc]"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                  >
                    Profile & settings
                  </Link>
                  {role === 'founder' ? (
                    <Link
                      href="/questionnaire/history"
                      className="block px-4 py-3 text-sm font-semibold text-[#062C4A] hover:bg-[#f8fafc]"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                    >
                      Assessment history
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="block w-full px-4 py-3 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                    role="menuitem"
                  >
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
            >
              Sign in
            </Link>
            <Link href="/signup" className="vf-btn-primary whitespace-nowrap !px-3 !py-1.5 text-sm shadow-md">
              Sign up
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}

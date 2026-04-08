'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { FounderLayoutClient } from '@/components/FounderLayoutClient';

const linkClass = (active: boolean) =>
  `block rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
    active ? 'bg-[#062C4A] text-[#F2D016]' : 'text-[var(--vf-text)] hover:bg-[var(--vf-surface-hover)]'
  }`;

function SettingsBody({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { role } = useAuth();

  const founderLinks = [
    { href: '/settings', label: 'Profile' },
    { href: '/settings/startup', label: 'Startup / idea' },
  ];
  const adminLinks = [{ href: '/settings', label: 'Profile' }];

  const links = role === 'founder' ? founderLinks : adminLinks;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-8 border-b border-[var(--vf-border)] pb-6">
        <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef] dark:bg-sky-900/30 dark:text-sky-100 dark:ring-sky-800">
          Account
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--vf-text)] md:text-3xl">Settings</h1>
        <p className="mt-2 text-sm text-[var(--vf-muted)]">Manage your profile and preferences.</p>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <nav className="shrink-0 lg:w-56" aria-label="Settings sections">
          <ul className="space-y-1 rounded-2xl border border-[var(--vf-border)] bg-[var(--card)] p-2 shadow-sm">
            {links.map(({ href, label }) => {
              const active =
                href === '/settings'
                  ? pathname === '/settings' || pathname === '/settings/'
                  : pathname === href || pathname?.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link href={href} className={linkClass(active)}>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { role, loading } = useAuth();

  if (loading) {
    return <div className="min-h-[40vh] p-8 text-sm text-[var(--vf-muted)]">Loading…</div>;
  }

  if (role === 'founder') {
    return (
      <FounderLayoutClient>
        <SettingsBody>{children}</SettingsBody>
      </FounderLayoutClient>
    );
  }

  return <SettingsBody>{children}</SettingsBody>;
}

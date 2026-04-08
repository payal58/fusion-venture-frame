'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/questionnaire', label: 'Assessment' },
  { href: '/questionnaire/context-history', label: 'My Notebook' },
  { href: '/canvas', label: 'Business Model Canvas' },
  { href: '/tasks', label: 'Tasks' },
  { href: '/roadmap', label: 'Roadmap' },
  { href: '/resources', label: 'Resources' },
];

function navActive(pathname: string, href: string) {
  if (href === '/questionnaire/context-history') {
    return pathname.startsWith('/questionnaire/context-history');
  }
  if (href === '/questionnaire') {
    return pathname.startsWith('/questionnaire') && !pathname.startsWith('/questionnaire/context-history');
  }
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

export function Sidebar({ collapsed }: { collapsed?: boolean }) {
  const pathname = usePathname();

  return (
    <aside
      className={`shrink-0 overflow-hidden border-r border-[#0a3b5c] bg-[#062C4A] shadow-[8px_0_32px_rgba(6,44,74,0.25)] transition-[width,padding,opacity] duration-200 ease-out ${
        collapsed ? 'w-0 border-0 p-0 opacity-0' : 'w-56 p-4 opacity-100'
      }`}
      aria-hidden={collapsed}
    >
      <div className="min-w-[13.5rem]">
        <div className="mb-4 flex items-center gap-2.5 px-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2D016] text-base font-black text-[#062C4A] shadow-sm">
            V
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">VentureFrame</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F2D016]/85">Founder portal</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {links.map(({ href, label }) => {
            const active = navActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                  active ? 'bg-[#F2D016] text-[#062C4A] shadow-md' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {active && (
                  <span
                    className="absolute right-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-l bg-[#F2D016] shadow-sm"
                    aria-hidden
                  />
                )}
                <span className={active ? 'pr-1' : ''}>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}

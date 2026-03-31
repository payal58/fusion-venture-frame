'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const linkClass = (active: boolean) =>
  `block rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
    active ? 'bg-[#062C4A] text-[#F2D016]' : 'text-[#062C4A] hover:bg-[#f4f6f9]'
  }`;

export default function AdminSettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="w-full">
      <div className="mb-8 border-b border-[#e8ecf2] pb-6">
        <span className="rounded-full bg-[#e8f4fc] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#062C4A] ring-1 ring-[#c5dcef]">
          Admin
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#062C4A] md:text-3xl">Settings</h1>
        <p className="mt-2 text-sm text-[#666666]">Account and profile.</p>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <nav className="shrink-0 lg:w-56" aria-label="Settings sections">
          <ul className="space-y-1 rounded-2xl border border-[#e8ecf2] bg-white p-2 shadow-sm">
            <li>
              <Link href="/admin/settings" className={linkClass(pathname === '/admin/settings' || pathname === '/admin/settings/')}>
                Profile
              </Link>
            </li>
          </ul>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

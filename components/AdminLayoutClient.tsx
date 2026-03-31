'use client';

import type { ReactNode } from 'react';
import { AdminSidebar } from '@/components/AdminSidebar';
import { useSidebarCollapse } from '@/components/SidebarCollapseContext';

export function AdminLayoutClient({ children }: { children: ReactNode }) {
  const { collapsed } = useSidebarCollapse();
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      <AdminSidebar collapsed={collapsed} />
      <main className="vf-founder-main flex-1 overflow-auto p-5 transition-[padding] md:p-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>
    </div>
  );
}

'use client';

import type { ReactNode } from 'react';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { SidebarCollapseProvider } from '@/components/SidebarCollapseContext';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SidebarCollapseProvider>
      <AnalyticsTracker />
      {children}
    </SidebarCollapseProvider>
  );
}

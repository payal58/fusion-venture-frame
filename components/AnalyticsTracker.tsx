'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';

/** Records page views for admin insights (DAU/WAU, top paths). */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const { user, getAccessToken } = useAuth();
  const lastPath = useRef<string | null>(null);
  const lastTs = useRef<number>(Date.now());

  useEffect(() => {
    if (!user || pathname === '/' || pathname === '/login' || pathname === '/signup') return;
    const prev = lastPath.current;
    const now = Date.now();
    const duration = prev && prev !== pathname ? Math.min(now - lastTs.current, 30 * 60 * 1000) : undefined;
    lastPath.current = pathname;
    lastTs.current = now;

    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      await fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({
          event_type: 'page_view',
          path: pathname,
          duration_ms: duration,
          meta: { from: prev ?? null },
        }),
      }).catch(() => {});
    })();
  }, [pathname, user, getAccessToken]);

  return null;
}

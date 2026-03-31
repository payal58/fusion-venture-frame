import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const JWT_COOKIE_NAME = 'vf_jwt';

/** Get Supabase token from HttpOnly cookie first, then Authorization header. */
export function getTokenFromRequest(request: NextRequest | Request): string | null {
  const headerToken = request.headers
    .get('authorization')
    ?.replace(/^Bearer\s/i, '')
    ?.trim();
  const cookieToken =
    'cookies' in request ? request.cookies?.get(JWT_COOKIE_NAME)?.value ?? null : null;
  // Prefer fresh Authorization header token (auto-refreshed by supabase-js), then cookie fallback.
  return headerToken ?? cookieToken ?? null;
}

export function createServerSupabaseClient(accessToken?: string | null) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(supabaseUrl, supabaseKey, {
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

/**
 * Service-role client for privileged server actions (e.g. signed URLs across users).
 * Returns null when the service key is not configured.
 */
export function createServiceRoleSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey);
}

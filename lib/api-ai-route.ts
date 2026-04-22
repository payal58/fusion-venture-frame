import { NextResponse } from 'next/server';
import { toAiErrorPayload } from '@/lib/ai-errors';
import { logEvent } from '@/lib/logger';
import { checkAiRateLimit, checkAiRateLimitPg, rateLimitMax } from '@/lib/rate-limit';

export type AiRouteKey = 'submit' | 'followups' | 'guidance' | 'canvas_feedback' | 'checklist_sync';

const ROUTE_ENV: Record<AiRouteKey, string> = {
  submit: 'AI_RATE_MAX_SUBMIT',
  followups: 'AI_RATE_MAX_FOLLOWUPS',
  guidance: 'AI_RATE_MAX_GUIDANCE',
  canvas_feedback: 'AI_RATE_MAX_CANVAS',
  checklist_sync: 'AI_RATE_MAX_SYNC',
};

const ROUTE_DEFAULT_MAX: Record<AiRouteKey, number> = {
  submit: 8,
  followups: 24,
  guidance: 30,
  canvas_feedback: 16,
  checklist_sync: 8,
};

export async function enforceAiRateLimit(
  supabaseOrUserId: unknown,
  route: AiRouteKey,
  userIdMaybe?: string
): Promise<NextResponse | null> {
  // Allow disabling app-side throttling entirely (useful for debugging).
  if (process.env.AI_RATE_LIMIT_DISABLED === '1') return null;

  const max = rateLimitMax(ROUTE_ENV[route], ROUTE_DEFAULT_MAX[route]);
  const durableEnabled = process.env.AI_RATE_LIMIT_MODE === 'pg';

  let rl: { ok: true } | { ok: false; retryAfterSec: number } | { ok: false; error: string };
  let userId: string | undefined;

  if (durableEnabled && supabaseOrUserId && typeof (supabaseOrUserId as any).rpc === 'function') {
    userId = userIdMaybe;
    rl = await checkAiRateLimitPg(supabaseOrUserId as any, route, max);
    if ('error' in rl && rl.error) {
      logEvent('warn', 'ai_rate_limit_pg_failed', { userId: userId ?? null, route, detail: rl.error });
      // Fallback to in-memory, but only if we have a userId.
      if (userId) rl = checkAiRateLimit(userId, route, max);
    }
  } else {
    userId = typeof supabaseOrUserId === 'string' ? (supabaseOrUserId as string) : userIdMaybe;
    if (!userId) return null;
    rl = checkAiRateLimit(userId, route, max);
  }

  if (rl.ok) return null;

  const retryAfterSec = (rl as any).retryAfterSec ?? 60;
  logEvent('warn', 'ai_rate_limited', { userId: userId ?? null, route, retryAfterSec });
  return NextResponse.json(
    {
      error: 'Too many AI requests. Please wait and try again.',
      code: 'RATE_LIMITED',
      retry_after_sec: retryAfterSec,
    },
    { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
  );
}

export function jsonAiFailure(
  event: string,
  userId: string | undefined,
  stage: string,
  err: unknown,
  status = 502,
  extra?: Record<string, unknown>
): NextResponse {
  const payload = toAiErrorPayload(err);
  logEvent('error', event, {
    userId: userId ?? null,
    stage,
    success: false,
    code: payload.code,
    detail: payload.detail ?? null,
    ...extra,
  });
  return NextResponse.json(
    {
      error: payload.error,
      code: payload.code,
      ...(payload.detail ? { detail: payload.detail } : {}),
      ...(extra ?? {}),
    },
    { status }
  );
}

export function jsonAiSuccess(event: string, userId: string | undefined, stage: string, extra?: Record<string, unknown>) {
  logEvent('info', event, { userId: userId ?? null, stage, success: true, ...extra });
}

/**
 * Lightweight in-memory rate limiter per user + route (resets on cold start).
 * For production scale, replace with Redis / Upstash.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function windowMs(): number {
  const n = Number(process.env.AI_RATE_WINDOW_MS);
  return Number.isFinite(n) && n > 0 ? n : 600_000;
}

export function checkAiRateLimit(
  userId: string,
  routeKey: string,
  maxRequests: number
): { ok: true } | { ok: false; retryAfterSec: number } {
  // Optional durable mode via Postgres RPC.
  // Enabled by setting AI_RATE_LIMIT_MODE=pg. This requires the `check_ai_rate_limit` function.
  // We keep the in-memory limiter as a no-deps fallback for local dev.
  if (process.env.AI_RATE_LIMIT_MODE === 'pg') {
    // The durable implementation is invoked from route handlers that already have a Supabase client.
    // If someone calls this function directly in pg-mode, we intentionally fall through to in-memory.
  }

  const now = Date.now();
  const win = windowMs();
  const key = `${userId}:${routeKey}`;
  const b = buckets.get(key);

  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + win });
    return { ok: true };
  }

  if (b.count >= maxRequests) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
  }

  b.count += 1;
  return { ok: true };
}

export function rateLimitMax(envKey: string, fallback: number): number {
  const n = Number(process.env[envKey]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export async function checkAiRateLimitPg(
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> },
  routeKey: string,
  maxRequests: number
): Promise<{ ok: true } | { ok: false; retryAfterSec: number } | { ok: false; error: string }> {
  const win = windowMs();
  const { data, error } = await supabase.rpc('check_ai_rate_limit', {
    p_route_key: routeKey,
    p_max_requests: maxRequests,
    p_window_ms: win,
  });

  if (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const row = Array.isArray(data) ? (data[0] as any) : (data as any);
  if (!row || typeof row.ok !== 'boolean') {
    return { ok: false, error: 'Invalid rate limit response' };
  }
  if (row.ok) return { ok: true };
  return { ok: false, retryAfterSec: Number(row.retry_after_sec) || 60 };
}

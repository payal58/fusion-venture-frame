import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { runAiJobsOnce } from '@/lib/ai-job-runner';

export const maxDuration = 60;

function requireRunnerKey(req: NextRequest): string | null {
  const key = req.headers.get('x-vf-runner-key') ?? '';
  const expected = process.env.AI_JOB_RUNNER_KEY ?? '';
  if (!expected) return 'AI_JOB_RUNNER_KEY is not configured';
  if (key !== expected) return 'Forbidden';
  return null;
}

export async function POST(request: NextRequest) {
  const denied = requireRunnerKey(request);
  if (denied) return NextResponse.json({ error: denied }, { status: denied === 'Forbidden' ? 403 : 500 });

  const max = Math.max(1, Math.min(20, Number(request.nextUrl.searchParams.get('max') ?? 5) || 5));
  try {
    const results = await runAiJobsOnce(max);
    return NextResponse.json({ ran: results.length, results });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg, code: 'RUN_FAILED' }, { status: 500 });
  }
}


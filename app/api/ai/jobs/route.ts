import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { enqueueAiJob, getAiJob, type AiJobType } from '@/lib/ai-jobs';

export async function POST(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    job_type?: AiJobType;
    payload?: Record<string, unknown>;
  };

  const jobType = body.job_type;
  if (!jobType) return NextResponse.json({ error: 'job_type required' }, { status: 400 });

  const { job, error } = await enqueueAiJob(supabase, user.id, jobType, body.payload ?? {});
  if (error) return NextResponse.json({ error, code: 'ENQUEUE_FAILED' }, { status: 500 });

  return NextResponse.json({ job });
}

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const jobId = request.nextUrl.searchParams.get('id') ?? '';
  if (!jobId) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const { job, error } = await getAiJob(supabase, user.id, jobId);
  if (error) return NextResponse.json({ error, code: 'GET_JOB_FAILED' }, { status: 500 });
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json({ job });
}


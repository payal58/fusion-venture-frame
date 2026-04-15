import { createServiceRoleSupabaseClient, createServerSupabaseClient } from '@/lib/supabase-server';
import { logEvent } from '@/lib/logger';

export type AiJobType = 'followups_generate' | 'checklist_sync';
export type AiJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type AiJobRow = {
  id: string;
  user_id: string;
  job_type: AiJobType | string;
  status: AiJobStatus | string;
  payload: unknown;
  result: unknown;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
};

export async function enqueueAiJob(
  supabase: ReturnType<typeof createServerSupabaseClient>,
  userId: string,
  jobType: AiJobType,
  payload: Record<string, unknown>
): Promise<{ job: AiJobRow | null; error: string | null }> {
  const { data, error } = await supabase
    .from('ai_jobs')
    .insert({
      user_id: userId,
      job_type: jobType,
      status: 'queued',
      payload,
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error) return { job: null, error: error.message };
  return { job: data as unknown as AiJobRow, error: null };
}

export async function getAiJob(
  supabase: ReturnType<typeof createServerSupabaseClient>,
  userId: string,
  jobId: string
): Promise<{ job: AiJobRow | null; error: string | null }> {
  const { data, error } = await supabase
    .from('ai_jobs')
    .select('*')
    .eq('id', jobId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return { job: null, error: error.message };
  return { job: (data as unknown as AiJobRow) ?? null, error: null };
}

export async function claimQueuedJobs(max = 5): Promise<{ jobs: AiJobRow[]; error: string | null }> {
  const service = createServiceRoleSupabaseClient();
  if (!service) return { jobs: [], error: 'Service role client not configured (SUPABASE_SERVICE_ROLE_KEY missing).' };
  const { data, error } = await service.rpc('claim_ai_jobs', { p_max: max });
  if (error) return { jobs: [], error: error.message };
  return { jobs: (Array.isArray(data) ? (data as unknown as AiJobRow[]) : []) ?? [], error: null };
}

export async function markJobSucceeded(jobId: string, result: unknown) {
  const service = createServiceRoleSupabaseClient();
  if (!service) throw new Error('Service role client not configured.');
  const now = new Date().toISOString();
  const { error } = await service
    .from('ai_jobs')
    .update({ status: 'succeeded', result, finished_at: now, updated_at: now, error: null })
    .eq('id', jobId);
  if (error) throw new Error(error.message);
}

export async function markJobFailed(jobId: string, errorMessage: string) {
  const service = createServiceRoleSupabaseClient();
  if (!service) throw new Error('Service role client not configured.');
  const now = new Date().toISOString();
  const { error } = await service
    .from('ai_jobs')
    .update({ status: 'failed', error: errorMessage, finished_at: now, updated_at: now })
    .eq('id', jobId);
  if (error) throw new Error(error.message);
  logEvent('error', 'ai_job_failed', { jobId, detail: errorMessage });
}


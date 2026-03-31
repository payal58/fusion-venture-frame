import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import {
  createServerSupabaseClient,
  createServiceRoleSupabaseClient,
  getTokenFromRequest,
} from '@/lib/supabase-server';

/** Returns a short-lived signed URL for a task evidence file (founder must own the task). */
export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  const { data: ev, error: evErr } = await supabase.from('task_evidence').select('*').eq('id', id).maybeSingle();

  if (evErr || !ev) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: task } = await supabase
    .from('user_checklist_tasks')
    .select('user_id')
    .eq('id', ev.user_task_id)
    .maybeSingle();

  if (!task || task.user_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const signer = createServiceRoleSupabaseClient() ?? supabase;
  const storagePath = ev.storage_path as string;
  const candidatePaths = storagePath.startsWith('evidence/')
    ? [storagePath, storagePath.slice('evidence/'.length)]
    : [storagePath, `evidence/${storagePath}`];

  for (const path of candidatePaths) {
    const { data: signed, error: signErr } = await signer.storage.from('evidence').createSignedUrl(path, 3600);
    if (!signErr && signed?.signedUrl) {
      return NextResponse.json({ url: signed.signedUrl, file_name: ev.file_name });
    }
  }

  return NextResponse.json(
    {
      error:
        'Could not create download link. Verify evidence storage object exists and SUPABASE_SERVICE_ROLE_KEY is configured.',
    },
    { status: 500 }
  );
}

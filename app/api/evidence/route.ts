import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';
import { logEvent } from '@/lib/logger';
import { validateEvidenceUpload } from '@/lib/upload-validation';

export async function POST(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const user_task_id = formData.get('user_task_id') as string | null;

  if (!file || !user_task_id) {
    return NextResponse.json({ error: 'file and user_task_id required', code: 'MISSING_FIELDS' }, { status: 400 });
  }

  const validated = validateEvidenceUpload(file);
  if (!validated.ok) {
    logEvent('warn', 'evidence_upload_rejected', { userId: user.id, reason: validated.error });
    return NextResponse.json({ error: validated.error, code: 'INVALID_UPLOAD' }, { status: 400 });
  }

  const { data: task } = await supabase
    .from('user_checklist_tasks')
    .select('id')
    .eq('id', user_task_id)
    .eq('user_id', user.id)
    .single();

  if (!task) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  const ext = file.name.split('.').pop() || 'bin';
  const storagePath = `evidence/${user.id}/${user_task_id}/${Date.now()}.${ext}`;

  const buf = await file.arrayBuffer();
  const { error: uploadError } = await supabase.storage
    .from('evidence')
    .upload(storagePath, buf, { contentType: file.type, upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: row, error } = await supabase
    .from('task_evidence')
    .insert({
      user_task_id,
      storage_path: storagePath,
      file_name: file.name,
    })
    .select('*')
    .single();

  if (error) {
    logEvent('error', 'evidence_db_insert_failed', { userId: user.id, detail: error.message });
    return NextResponse.json({ error: error.message, code: 'DB_INSERT_FAILED' }, { status: 500 });
  }
  logEvent('info', 'evidence_upload_ok', { userId: user.id, task_id: user_task_id, bytes: file.size });
  return NextResponse.json(row);
}

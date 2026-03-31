import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { createServiceRoleSupabaseClient } from '@/lib/supabase-server';

/** Signed URL for admins to open founder checklist evidence files. */
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return admin.response;
  const { supabase } = admin.ctx;

  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  const { data: ev, error: evErr } = await supabase.from('task_evidence').select('*').eq('id', id).maybeSingle();

  if (evErr || !ev) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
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

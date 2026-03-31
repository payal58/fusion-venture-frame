import { NextResponse } from 'next/server';
// Required for pdf.js on Node / Vercel (workers + DOM polyfills). See pdf-parse README (serverless).
import 'pdf-parse/worker';
import { PDFParse } from 'pdf-parse';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

async function extractFileText(file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buf = Buffer.from(await file.arrayBuffer());
  if (ext === 'pdf') {
    const parser = new PDFParse({ data: buf });
    const parsed = await parser.getText();
    await parser.destroy();
    return parsed.text?.trim() ?? '';
  }
  if (['txt', 'md', 'markdown', 'json', 'csv'].includes(ext)) {
    return buf.toString('utf-8').trim();
  }
  throw new Error('Unsupported file type. Upload PDF or text file.');
}

export async function POST(request: Request) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const form = await request.formData();
  const responseSetId = String(form.get('response_set_id') ?? '').trim();
  const businessPlanText = String(form.get('business_plan_text') ?? '').trim();
  const file = form.get('file') as File | null;
  if (!responseSetId) {
    return NextResponse.json({ error: 'response_set_id required' }, { status: 400 });
  }

  const { data: responseSet } = await supabase
    .from('response_sets')
    .select('id')
    .eq('id', responseSetId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!responseSet) {
    return NextResponse.json({ error: 'Response set not found' }, { status: 404 });
  }

  let extracted = '';
  let fileName: string | null = null;
  if (file && file.size > 0) {
    try {
      extracted = await extractFileText(file);
      fileName = file.name;
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Could not parse uploaded file' },
        { status: 400 }
      );
    }
  }

  const mergedText = [businessPlanText, extracted].filter(Boolean).join('\n\n');
  const { error } = await supabase
    .from('response_sets')
    .update({
      business_plan_text: mergedText || null,
      business_plan_file_name: fileName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', responseSetId)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { error: insertErr } = await supabase.from('response_set_context_history').insert({
    response_set_id: responseSetId,
    user_id: user.id,
    business_plan_text: mergedText || null,
    business_plan_file_name: fileName,
  });

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, extracted_chars: mergedText.length });
}

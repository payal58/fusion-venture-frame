import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  const role = profile?.role;

  const { searchParams } = new URL(request.url);
  const all = searchParams.get('all') === '1';

  if (role === 'founder' && !all) {
    const [{ data: stageRow }, { data: latestResponseSet }] = await Promise.all([
      supabase
        .from('business_stage')
        .select('stage, inferred_industry')
        .eq('user_id', user.id)
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('response_sets')
        .select('business_plan_text, ai_followup_answers')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const stage = stageRow?.stage ?? null;
    const inferredIndustry = (stageRow as { inferred_industry?: string | null } | null)?.inferred_industry ?? null;

    const contextText = [
      (latestResponseSet as { business_plan_text?: string | null } | null)?.business_plan_text ?? '',
      JSON.stringify(
        (latestResponseSet as { ai_followup_answers?: Record<string, string> | null } | null)?.ai_followup_answers ??
          {}
      ),
    ]
      .join(' ')
      .toLowerCase();

    const { data, error } = await supabase
      .from('resources')
      .select('*')
      .or(`stage.is.null${stage ? `,stage.eq.${stage}` : ''}`)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const scored = (data ?? []).map((r) => {
      const tags = Array.isArray((r as { tags?: unknown }).tags)
        ? ((r as { tags?: string[] }).tags ?? [])
        : [];
      const industries = Array.isArray((r as { industries?: unknown }).industries)
        ? ((r as { industries?: string[] }).industries ?? [])
        : [];
      const category = ((r as { category?: string | null }).category ?? '').toLowerCase();

      let relevance = 0;
      if (!r.stage) relevance += 5;
      if (stage && r.stage === stage) relevance += 30;
      if (inferredIndustry && industries.some((i) => i.toLowerCase() === inferredIndustry.toLowerCase())) relevance += 25;
      if (category && contextText.includes(category)) relevance += 10;
      for (const tag of tags) {
        if (contextText.includes(tag.toLowerCase())) relevance += 5;
      }
      return { ...r, relevance_score: Math.min(relevance, 100) };
    });

    scored.sort((a, b) => {
      const ra = (a as { relevance_score?: number }).relevance_score ?? 0;
      const rb = (b as { relevance_score?: number }).relevance_score ?? 0;
      if (rb !== ra) return rb - ra;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return NextResponse.json(scored);
  }

  if (role !== 'admin' && role !== 'consultant') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data, error } = await supabase
    .from('resources')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  const role = profile?.role;
  if (role !== 'admin' && role !== 'consultant') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = (await request.json()) as {
    type?: 'file' | 'link' | 'text';
    title?: string;
    description?: string | null;
    stage?: 'idea' | 'validation' | 'early_revenue' | 'growth' | null;
    url?: string | null;
    storage_bucket?: string | null;
    storage_path?: string | null;
    file_name?: string | null;
    mime_type?: string | null;
    category?: string | null;
    tags?: string[] | null;
    industries?: string[] | null;
  };

  if (!body?.title?.trim()) {
    return NextResponse.json({ error: 'title required' }, { status: 400 });
  }

  const row = {
    type: body.type ?? 'file',
    title: body.title.trim(),
    description: body.description ?? null,
    stage: body.stage ?? null,
    url: body.url ?? null,
    storage_bucket: body.storage_bucket ?? null,
    storage_path: body.storage_path ?? null,
    file_name: body.file_name ?? null,
    mime_type: body.mime_type ?? null,
    category: body.category?.trim() || null,
    tags: (body.tags ?? []).map((x) => x.trim()).filter(Boolean),
    industries: (body.industries ?? []).map((x) => x.trim()).filter(Boolean),
    created_by: user.id,
  };

  const { data, error } = await supabase.from('resources').insert(row).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

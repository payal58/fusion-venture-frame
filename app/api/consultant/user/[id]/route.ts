import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'consultant') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id: founderId } = await params;

  const { data: assignment } = await supabase
    .from('consultant_assignments')
    .select('id')
    .eq('consultant_id', user.id)
    .eq('founder_id', founderId)
    .maybeSingle();

  if (!assignment) {
    return NextResponse.json({ error: 'Founder not assigned to you' }, { status: 403 });
  }

  const { data: founder } = await supabase
    .from('profiles')
    .select('id, email, full_name, created_at')
    .eq('id', founderId)
    .single();

  if (!founder) {
    return NextResponse.json({ error: 'Founder not found' }, { status: 404 });
  }

  const { data: stage } = await supabase
    .from('business_stage')
    .select('*')
    .eq('user_id', founderId)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: tasks } = await supabase
    .from('user_checklist_tasks')
    .select(`
      *,
      checklist_templates (title, description, order_index)
    `)
    .eq('user_id', founderId)
    .order('created_at');

  const tasksWithTemplate = (tasks ?? []).map((t: { checklist_templates: unknown[] | unknown }) => ({
    ...t,
    template: Array.isArray(t.checklist_templates) ? t.checklist_templates[0] : t.checklist_templates,
  }));

  return NextResponse.json({
    founder,
    stage,
    tasks: tasksWithTemplate,
  });
}

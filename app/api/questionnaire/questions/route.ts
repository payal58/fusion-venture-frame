import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s/i, '') ?? null;
  const supabase = createServerSupabaseClient(token);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const questionnaireId = searchParams.get('questionnaire_id');

  if (!questionnaireId) {
    return NextResponse.json({ error: 'questionnaire_id required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .eq('questionnaire_id', questionnaireId)
    .order('order_index', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

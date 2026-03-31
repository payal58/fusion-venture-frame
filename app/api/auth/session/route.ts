import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getTokenFromRequest } from '@/lib/supabase-server';

const JWT_COOKIE_NAME = 'vf_jwt';

export async function GET(request: NextRequest) {
  const token = getTokenFromRequest(request);
  const supabase = createServerSupabaseClient(token);

  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return NextResponse.json({ user: { ...user, profile: profile ?? null } });
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { token?: string };
  const token = body?.token ?? null;
  if (!token) {
    return NextResponse.json({ error: 'Token is required' }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(JWT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

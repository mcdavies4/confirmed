import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';

// The Konfam Android app registers its Firebase token here after the user allows notifications.
export async function POST(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { token, platform } = await request.json().catch(() => ({}));
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
    return NextResponse.json({ error: 'Bad token' }, { status: 400 });
  }
  const { error } = await createAdmin()
    .from('fcm_tokens')
    .upsert({ user_id: user.id, token, platform: platform === 'ios' ? 'ios' : 'android', last_seen: new Date().toISOString() }, { onConflict: 'token' });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

type Sub = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner gets payment alerts' }, { status: 403 });

  const sub = (await request.json().catch(() => ({}))) as Sub;
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 });
  }

  const { error } = await createAdmin()
    .from('push_subscriptions')
    .upsert(
      { user_id: auth.user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      { onConflict: 'endpoint' }
    );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { endpoint } = (await request.json().catch(() => ({}))) as { endpoint?: string };
  if (endpoint) {
    await createAdmin().from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', auth.user.id);
  }
  return NextResponse.json({ ok: true });
}

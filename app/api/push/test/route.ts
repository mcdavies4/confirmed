import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { pushToUser } from '@/lib/push';

export async function POST() {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const r = await pushToUser(auth.user.id, {
    title: '₦5,000 received',
    body: 'Test alert — this is how payments will look on your phone',
    url: '/dashboard',
    tag: 'test',
  });
  if (!r.sent) return NextResponse.json({ error: r.reason ?? 'No devices enabled yet' }, { status: 400 });
  return NextResponse.json({ ok: true, sent: r.sent });
}

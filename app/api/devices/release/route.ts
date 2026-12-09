import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

// Owner says "I know about this phone, it's fine" — stops alerts and unblocks it.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const { device_id } = (await request.json().catch(() => ({}))) as { device_id?: string };
  if (!device_id) return NextResponse.json({ error: 'Missing device' }, { status: 400 });

  const admin = createAdmin();
  const now = new Date().toISOString();
  await admin.from('staff_devices').update({ released_at: now }).eq('device_id', device_id).eq('seller_id', auth.m.sellerId);
  await admin.from('device_alerts').update({ resolved_at: now }).eq('device_id', device_id).eq('seller_id', auth.m.sellerId);
  return NextResponse.json({ ok: true });
}

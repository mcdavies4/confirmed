import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { newPairCode, PAIR_MINUTES } from '@/lib/counter';

// Owner: new pairing code (re-pair or replace a device). Unpairs the old device.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const { data, error } = await createAdmin()
    .from('counters')
    .update({
      token_hash: null,
      paired_at: null,
      active: true,
      pair_code: newPairCode(),
      pair_expires_at: new Date(Date.now() + PAIR_MINUTES * 60_000).toISOString(),
    })
    .eq('id', id)
    .eq('seller_id', auth.m.sellerId)
    .select('id, name, pair_code, pair_expires_at, paired_at, last_seen, active')
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Not found' }, { status: 404 });
  return NextResponse.json({ counter: data });
}

// Owner removes a counter screen. The device shows the pairing screen on its next check.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  await createAdmin().from('counters').delete().eq('id', id).eq('seller_id', auth.m.sellerId);
  return NextResponse.json({ ok: true });
}

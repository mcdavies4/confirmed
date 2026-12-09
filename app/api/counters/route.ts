import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { newPairCode, PAIR_MINUTES } from '@/lib/counter';

const MAX_COUNTERS = 10;

// Owner adds a counter screen and gets a one-time pairing code.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const admin = createAdmin();
  const { count } = await admin.from('counters').select('id', { count: 'exact', head: true }).eq('seller_id', auth.m.sellerId);
  if ((count ?? 0) >= MAX_COUNTERS) return NextResponse.json({ error: `Limit of ${MAX_COUNTERS} counter screens` }, { status: 400 });

  const name = String(body.name ?? '').trim().slice(0, 30) || `Till ${(count ?? 0) + 1}`;
  const { data, error } = await admin
    .from('counters')
    .insert({
      seller_id: auth.m.sellerId,
      name,
      pair_code: newPairCode(),
      pair_expires_at: new Date(Date.now() + PAIR_MINUTES * 60_000).toISOString(),
    })
    .select('id, name, pair_code, pair_expires_at, paired_at, last_seen, active')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ counter: data });
}

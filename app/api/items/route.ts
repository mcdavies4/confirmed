import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

const MAX_ITEMS = 60;

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner can edit items' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? '').trim().slice(0, 40);
  const priceKobo = Math.round(Number(body.price) * 100);
  if (!name || !Number.isFinite(priceKobo) || priceKobo < 10000 || priceKobo > 500_000_000) {
    return NextResponse.json({ error: 'Enter a name and a price from ₦100' }, { status: 400 });
  }

  const admin = createAdmin();
  const { count } = await admin.from('items').select('id', { count: 'exact', head: true }).eq('seller_id', auth.m.sellerId);
  if ((count ?? 0) >= MAX_ITEMS) return NextResponse.json({ error: `Limit of ${MAX_ITEMS} items` }, { status: 400 });

  const { data, error } = await admin
    .from('items')
    .insert({ seller_id: auth.m.sellerId, name, price_kobo: priceKobo, sort: count ?? 0 })
    .select('id, name, price_kobo, active, sort')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ item: data });
}

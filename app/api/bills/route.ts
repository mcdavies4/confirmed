import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { priceCart } from '@/lib/items';
import { showOnCounter } from '@/lib/counter';

const MIN_KOBO = 100 * 100;
const MAX_KOBO = 5_000_000 * 100;

// Opens a split bill. No money moves until a payer takes a share.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, m } = auth;

  const body = await request.json().catch(() => ({}));
  const userNote = body.note ? String(body.note).trim().slice(0, 80) : null;

  let totalKobo: number;
  let note = userNote;
  let items: unknown = null;
  try {
    const priced = await priceCart(m.sellerId, body.cart);
    if (priced) {
      totalKobo = priced.amountKobo;
      items = priced.items;
      note = userNote || priced.note;
    } else {
      totalKobo = Math.round(Number(body.amount) * 100);
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  if (!Number.isFinite(totalKobo) || totalKobo < MIN_KOBO * 2 || totalKobo > MAX_KOBO) {
    return NextResponse.json({ error: 'A split bill must be between ₦200 and ₦5,000,000' }, { status: 400 });
  }

  const { data, error } = await createAdmin()
    .from('bills')
    .insert({
      seller_id: m.sellerId,
      created_by: user.id,
      created_by_name: m.displayName,
      total_kobo: totalKobo,
      note,
      items,
    })
    .select('id')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await showOnCounter(body.counterId, m.sellerId, { billId: data.id });
  return NextResponse.json({ id: data.id });
}

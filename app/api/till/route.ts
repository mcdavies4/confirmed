import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { priceCart } from '@/lib/items';
import { closedToday } from '@/lib/close';
import { todayLagosISODate } from '@/lib/format';

// Record a sale the customer paid in cash or on a POS terminal.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, m } = auth;

  if (await closedToday(m.sellerId, user.id, todayLagosISODate())) {
    return NextResponse.json({ error: 'You’ve already closed your till today. Ask the owner to reopen it.' }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const kind = body.kind === 'pos' ? 'pos' : body.kind === 'cash' ? 'cash' : null;
  if (!kind) return NextResponse.json({ error: 'Choose cash or POS' }, { status: 400 });
  const userNote = body.note ? String(body.note).trim().slice(0, 80) : null;

  let amountKobo: number;
  let note = userNote;
  let items: unknown = null;
  try {
    const priced = await priceCart(m.sellerId, body.cart);
    if (priced) {
      amountKobo = priced.amountKobo;
      items = priced.items;
      note = userNote || priced.note;
    } else {
      amountKobo = Math.round(Number(body.amount) * 100);
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  if (!Number.isFinite(amountKobo) || amountKobo < 100 || amountKobo > 500_000_000) {
    return NextResponse.json({ error: 'Enter an amount' }, { status: 400 });
  }

  const { data, error } = await createAdmin()
    .from('till_entries')
    .insert({ seller_id: m.sellerId, created_by: user.id, created_by_name: m.displayName, kind, amount_kobo: amountKobo, note, items })
    .select('id, kind, amount_kobo, note, created_at')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entry: data });
}

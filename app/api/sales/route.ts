import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { createSaleCharge } from '@/lib/createSale';
import { priceCart } from '@/lib/items';
import { getDeviceId, trackSaleDevice } from '@/lib/devices';
import { showOnCounter } from '@/lib/counter';

const MIN_KOBO = 100 * 100;
const MAX_KOBO = 5_000_000 * 100;

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, m } = auth;

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('id, business_name, bachs_account_id, bachs_bank_transfer_status, bachs_payouts_status, bachs_card_status, bachs_transfers_status, bachs_payment_model')
    .eq('id', m.sellerId)
    .maybeSingle();
  if (!seller) return NextResponse.json({ error: 'Business not found' }, { status: 400 });

  const body = await request.json().catch(() => ({}));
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

  if (!Number.isFinite(amountKobo) || amountKobo < MIN_KOBO || amountKobo > MAX_KOBO) {
    return NextResponse.json({ error: 'Amount must be between ₦100 and ₦5,000,000' }, { status: 400 });
  }

  try {
    const deviceId = await getDeviceId();
    const sale = await createSaleCharge({
      seller,
      amountKobo,
      note,
      items,
      createdBy: user.id,
      createdByName: m.displayName,
      deviceId,
    });
    await trackSaleDevice(deviceId, m, user.id);
    await showOnCounter(body.counterId, m.sellerId, { saleId: sale.id });
    return NextResponse.json({ id: sale.id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

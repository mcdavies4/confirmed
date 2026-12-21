import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { initializeTransaction } from '@/lib/paystack';
import { newReference } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';
import { clientIp, rateLimited, tooMany } from '@/lib/rateLimit';

const CHANNELS = ['card', 'ussd', 'bank'];

// Public: the customer chooses to pay this sale by card (or another method) instead of the transfer number.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (rateLimited(`checkout:${clientIp(request)}`, 20, 60_000)) return tooMany();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const admin = createAdmin();
  const { data: sale } = await admin
    .from('sales')
    .select('id, seller_id, status, amount_kobo, expires_at, alt_reference, alt_checkout_url, bill_id, provider, checkout_url')
    .eq('id', id)
    .maybeSingle();
  if (!sale) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (sale.status === 'paid') return NextResponse.json({ error: 'This payment is already complete' }, { status: 400 });
  if (sale.status !== 'pending' || (sale.expires_at && Date.parse(sale.expires_at) < Date.now())) {
    return NextResponse.json({ error: 'This payment has expired. Ask the cashier for a new one.' }, { status: 400 });
  }

  // Bachs: the sale's own hosted checkout already offers card and transfer to the same shop.
  if (sale.provider === 'bachs') {
    return sale.checkout_url
      ? NextResponse.json({ url: sale.checkout_url })
      : NextResponse.json({ error: 'Checkout not available for this payment' }, { status: 400 });
  }

  // Reuse the same checkout if they tap twice — one checkout per sale.
  if (sale.alt_reference && sale.alt_checkout_url) return NextResponse.json({ url: sale.alt_checkout_url });

  const { data: seller } = await admin.from('sellers').select('id, subaccount_code').eq('id', sale.seller_id).maybeSingle();
  if (!seller) return NextResponse.json({ error: 'Business not found' }, { status: 400 });

  const cfg = pricingConfig('paystack');
  const reference = `${newReference()}-C`;
  const origin = process.env.APP_URL || new URL(request.url).origin;
  const back = sale.bill_id ? `${origin}/b/${sale.bill_id}?done=${sale.id}` : `${origin}/pay/${sale.id}?done=1`;

  try {
    const init = await initializeTransaction({
      email: `walkin+${reference.toLowerCase()}@${process.env.CUSTOMER_EMAIL_DOMAIN || 'confirmed.ng'}`,
      amountKobo: sale.amount_kobo,
      reference,
      subaccount: seller.subaccount_code,
      bearer: cfg.feeBearer,
      transactionChargeKobo: platformFee(sale.amount_kobo, cfg),
      callbackUrl: back,
      channels: CHANNELS,
      metadata: { sale_id: sale.id, seller_id: seller.id, kind: 'checkout' },
    });
    await admin.from('sales').update({ alt_reference: reference, alt_checkout_url: init.authorization_url }).eq('id', sale.id);
    return NextResponse.json({ url: init.authorization_url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

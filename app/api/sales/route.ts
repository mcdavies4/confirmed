import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { chargeBankTransfer } from '@/lib/paystack';
import { newReference } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';
import { getDeviceId, trackSaleDevice } from '@/lib/devices';

const MIN_NAIRA = 100;
const MAX_NAIRA = 5_000_000;

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, m } = auth;

  const admin = createAdmin();
  const { data: seller } = await admin
    .from('sellers')
    .select('id, business_name, subaccount_code')
    .eq('id', m.sellerId)
    .maybeSingle();
  if (!seller) return NextResponse.json({ error: 'Business not found' }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const amountNaira = Math.round(Number(body.amount) * 100) / 100;
  const note = body.note ? String(body.note).trim().slice(0, 80) : null;
  if (!Number.isFinite(amountNaira) || amountNaira < MIN_NAIRA || amountNaira > MAX_NAIRA) {
    return NextResponse.json(
      { error: `Amount must be between ₦${MIN_NAIRA.toLocaleString()} and ₦${MAX_NAIRA.toLocaleString()}` },
      { status: 400 }
    );
  }
  const amountKobo = Math.round(amountNaira * 100);
  const deviceId = await getDeviceId();

  const reference = newReference();
  const minutes = Number(process.env.SALE_EXPIRY_MINUTES ?? '30') || 30;
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const domain = process.env.CUSTOMER_EMAIL_DOMAIN || 'confirmed.ng';
  const cfg = pricingConfig();
  const bearer = cfg.feeBearer;

  try {
    const charge = await chargeBankTransfer({
      email: `walkin+${reference.toLowerCase()}@${domain}`,
      amountKobo,
      reference,
      subaccount: seller.subaccount_code,
      bearer,
      expiresAt,
      transactionChargeKobo: platformFee(amountKobo, cfg),
      metadata: { seller_id: seller.id, created_by: user.id, cashier: m.displayName, note },
    });

    if (!charge.account_number) {
      throw new Error(charge.display_text || 'Paystack did not return an account number. Is Pay with Transfer enabled?');
    }

    const { data: sale, error } = await admin
      .from('sales')
      .insert({
        seller_id: seller.id,
        created_by: user.id,
        created_by_name: m.displayName,
        device_id: deviceId,
        amount_kobo: amountKobo,
        note,
        reference,
        status: 'pending',
        pay_bank: charge.bank?.name ?? 'Bank',
        pay_account_number: charge.account_number,
        pay_account_name: charge.account_name ?? seller.business_name,
        expires_at: charge.account_expires_at ?? expiresAt,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);

    await trackSaleDevice(deviceId, m, user.id);
    return NextResponse.json({ id: sale.id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

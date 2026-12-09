import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { createSubaccount, resolveAccount } from '@/lib/paystack';
import { getMembership } from '@/lib/membership';
import { pricingConfig } from '@/lib/pricing';
import { getDeviceId, newBusinessBlocked } from '@/lib/devices';

export async function POST(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const businessName = String(body.businessName ?? '').trim().slice(0, 60);
  const bankCode = String(body.bankCode ?? '');
  const accountNumber = String(body.accountNumber ?? '');

  if (!businessName || !bankCode || !/^\d{10}$/.test(accountNumber)) {
    return NextResponse.json({ error: 'Fill in all fields' }, { status: 400 });
  }

  const admin = createAdmin();
  const existing = await getMembership(user);
  if (existing?.role === 'owner') return NextResponse.json({ ok: true });
  if (existing) {
    return NextResponse.json({ error: `This email is a cashier at ${existing.businessName}. Use another email to open your own business.` }, { status: 400 });
  }

  if (await newBusinessBlocked(await getDeviceId())) {
    return NextResponse.json(
      {
        error:
          'This phone was recently used as a cashier at another business on Confirmed, so it can’t open a new business yet. Ask that owner to release it from their Staff page, or contact support.',
      },
      { status: 403 }
    );
  }

  try {
    const resolved = await resolveAccount(accountNumber, bankCode);
    const fee = pricingConfig().platformPercent;
    const sub = await createSubaccount({
      business_name: businessName,
      settlement_bank: bankCode,
      account_number: accountNumber,
      percentage_charge: Number.isFinite(fee) ? fee : 0.5,
    });

    let error: { code?: string; message: string } | null = null;
    for (let i = 0; i < 6; i++) {
      const shopCode = String(Math.floor(10000 + Math.random() * 90000));
      ({ error } = await admin.from('sellers').insert({
        id: user.id,
        business_name: businessName,
        bank_code: bankCode,
        bank_name: sub.settlement_bank ?? bankCode,
        account_number: accountNumber,
        account_name: resolved.account_name,
        subaccount_code: sub.subaccount_code,
        shop_code: shopCode,
      }));
      if (!error || !/shop_code/.test(error.message)) break;
    }
    if (error) throw new Error(error.message);

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

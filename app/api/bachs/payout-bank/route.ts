import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { addPayoutDestination } from '@/lib/bachs';
import { refreshBachsSeller } from '@/lib/bachsSeller';

// Owner only: set the bank (OPay, Moniepoint, GTBank…) that the shop's money pays out to, from inside Konfam.
export async function POST(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const bankCode = String(body.bankCode ?? '').trim();
  const accountNumber = String(body.accountNumber ?? '').replace(/\D/g, '');
  if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
    return NextResponse.json({ error: 'Pick your bank and enter the 10-digit account number' }, { status: 400 });
  }

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('bachs_account_id, business_name, provider')
    .eq('id', user.id)
    .maybeSingle();
  if (!seller?.bachs_account_id || seller.provider !== 'bachs') {
    return NextResponse.json({ error: 'Only the shop owner can change the payout bank' }, { status: 403 });
  }

  try {
    const dest = await addPayoutDestination(seller.bachs_account_id, { bankCode, accountNumber, label: seller.business_name });
    await refreshBachsSeller({ sellerId: user.id }).catch(() => null);
    return NextResponse.json({ ok: true, destination: dest });
  } catch (e) {
    const msg = (e as Error).message;
    const friendly = /VALIDATION|resolve|name/i.test(msg) ? 'The bank could not confirm that account number. Check the bank and number.' : msg;
    return NextResponse.json({ error: friendly }, { status: 400 });
  }
}

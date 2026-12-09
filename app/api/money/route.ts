import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { getConnectedBalance, getPayoutSchedule } from '@/lib/bachs';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  const admin = createAdmin();
  const { data: seller } = await admin.from('sellers').select('bachs_account_id, bachs_payouts_status').eq('id', auth.m.sellerId).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.json({ error: 'Connect Bachs in Settings first.' }, { status: 400 });
  try {
    const [balance, schedule] = await Promise.all([
      getConnectedBalance(seller.bachs_account_id),
      getPayoutSchedule(seller.bachs_account_id),
    ]);
    const { data: payouts } = await admin.from('bachs_payouts').select('id, status, amount_kobo, fee_kobo, total_debited_kobo, currency, reference, failure_reason, created_at, paid_at').eq('seller_id', auth.m.sellerId).order('created_at', { ascending: false }).limit(20);
    const ngn = balance.balances?.find((b) => b.currency === 'NGN') ?? { currency: 'NGN', available_balance: '0.00', pending_balance: '0.00', reserve_balance: '0.00' };
    return NextResponse.json({ balance: ngn, schedule: schedule.schedule_by_currency?.NGN ?? { interval: 'manual' }, payouts: payouts ?? [], payoutsStatus: seller.bachs_payouts_status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

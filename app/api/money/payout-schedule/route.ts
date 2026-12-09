import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { setPayoutSchedule } from '@/lib/bachs';

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const interval = body.interval === 'instant' ? 'instant' : body.interval === 'daily' ? 'daily' : body.interval === 'manual' ? 'manual' : null;
  if (!interval) return NextResponse.json({ error: 'Choose instant, daily or manual.' }, { status: 400 });
  const { data: seller } = await createAdmin().from('sellers').select('bachs_account_id, bachs_payouts_status').eq('id', auth.m.sellerId).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.json({ error: 'Connect Bachs first.' }, { status: 400 });
  if (interval !== 'manual' && seller.bachs_payouts_status !== 'active') return NextResponse.json({ error: 'Bachs payouts are not active for this merchant yet.' }, { status: 400 });
  try {
    const result = await setPayoutSchedule(seller.bachs_account_id, interval);
    return NextResponse.json({ ok: true, schedule: result.schedule_by_currency?.NGN ?? { interval } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

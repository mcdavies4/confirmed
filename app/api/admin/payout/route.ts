import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { isAdmin } from '@/lib/admin';
import { payoutAvailable } from '@/lib/bachs';

// Admin only: pay a shop's available balance to its own bank now (same as the nightly payout).
export async function POST(req: Request) {
  const { user } = await getUser();
  if (!user || !isAdmin(user.email)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { sellerId } = await req.json().catch(() => ({}));
  const { data: s } = await createAdmin().from('sellers').select('bachs_account_id').eq('id', String(sellerId ?? '')).maybeSingle();
  if (!s?.bachs_account_id) return NextResponse.json({ error: 'That shop has no Bachs account.' }, { status: 400 });
  try {
    const r = await payoutAvailable(s.bachs_account_id, `KADM-${Date.now().toString(36).toUpperCase()}`);
    if (r.skipped) return NextResponse.json({ error: `Nothing to pay out yet (needs at least ₦${Number(process.env.BACHS_PAYOUT_MIN_NAIRA ?? '1000').toLocaleString('en-NG')} after the ₦50 fee).` }, { status: 400 });
    console.info('[admin payout]', user.email, s.bachs_account_id, r.amountKobo, r.id);
    return NextResponse.json({ ok: true, amountKobo: r.amountKobo, status: r.status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

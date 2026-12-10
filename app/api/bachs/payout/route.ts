import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { payoutAvailable } from '@/lib/bachs';

// Owner only: send the shop's available Bachs balance to its bank now.
export async function POST() {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('bachs_account_id, provider')
    .eq('id', user.id)
    .maybeSingle();
  if (!seller?.bachs_account_id || seller.provider !== 'bachs') {
    return NextResponse.json({ error: 'Only the owner of a Bachs shop can do this' }, { status: 403 });
  }
  try {
    const r = await payoutAvailable(seller.bachs_account_id, `CNF-PO-${Date.now().toString(36).toUpperCase()}`);
    if (r.skipped) return NextResponse.json({ error: 'Not enough available yet. New payments become available after Bachs settles them.' }, { status: 400 });
    return NextResponse.json({ ok: true, amountKobo: r.amountKobo, status: r.status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

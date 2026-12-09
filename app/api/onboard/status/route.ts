import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { getConnectedAccount, getConnectedAccountCapabilities } from '@/lib/bachs';

export async function GET() {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const admin = createAdmin();
  const { data: seller } = await admin.from('sellers').select('bachs_account_id').eq('id', user.id).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.json({ connected: false });
  try {
    const [account, capabilityList] = await Promise.all([getConnectedAccount(seller.bachs_account_id), getConnectedAccountCapabilities(seller.bachs_account_id)]);
    const caps = Object.fromEntries((capabilityList.items ?? []).map((c) => [c.name, c]));
    const outstanding = account.requirements?.currently_due ?? [];
    const bankStatus = caps.bank_transfer?.status ?? 'pending';
    const payoutStatus = caps.payouts?.status ?? 'pending';
    const cardStatus = caps.ngn_card_collection?.status ?? 'pending';
    await admin.from('sellers').update({
      bachs_bank_transfer_status: bankStatus,
      bachs_payouts_status: payoutStatus,
      bachs_card_status: cardStatus,
      bachs_onboarding_status: outstanding.length ? 'action_required' : 'submitted',
    }).eq('id', user.id);
    return NextResponse.json({ connected: true, bankTransferStatus: bankStatus, payoutsStatus: payoutStatus, cardStatus, outstanding });
  } catch (e) {
    return NextResponse.json({ connected: true, error: (e as Error).message }, { status: 502 });
  }
}

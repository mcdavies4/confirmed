import { createAdmin } from '@/lib/supabase/admin';
import { accountState, getConnectedAccount, payoutDestinations } from '@/lib/bachs';

/** Reads the shop's Bachs account and stores whether it can take payments and which bank it pays out to. */
export async function refreshBachsSeller(by: { sellerId?: string; accountId?: string }) {
  const admin = createAdmin();
  let q = admin.from('sellers').select('id, bachs_account_id').eq('provider', 'bachs');
  q = by.sellerId ? q.eq('id', by.sellerId) : q.eq('bachs_account_id', by.accountId ?? '');
  const { data: seller } = await q.maybeSingle();
  if (!seller?.bachs_account_id) return null;

  const acct = await getConnectedAccount(seller.bachs_account_id);
  const state = accountState(acct);
  const update: Record<string, unknown> = {
    bachs_ready: state.ready,
    bachs_status: state.status,
    bachs_checked_at: new Date().toISOString(),
  };

  const dests = await payoutDestinations(seller.bachs_account_id).catch(() => []);
  const dest = dests.find((d) => d.is_default) ?? dests[0];
  if (dest) {
    if (dest.account_name) update.account_name = dest.account_name;
    if (dest.bank_name) update.bank_name = dest.bank_name;
    if (dest.account_number) update.account_number = dest.account_number;
  }

  await admin.from('sellers').update(update).eq('id', seller.id);
  return state;
}

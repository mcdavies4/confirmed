import { createAdmin } from '@/lib/supabase/admin';
import { accountState, getConnectedAccount, payoutDestinations, pickDestination } from '@/lib/bachs';
import { sendVerificationEmail } from '@/lib/verifyEmails';

/** Reads the shop's Bachs account and stores whether it can take payments and which bank it pays out to. */
export async function refreshBachsSeller(by: { sellerId?: string; accountId?: string }) {
  const admin = createAdmin();
  let q = admin.from('sellers').select('id, business_name, bachs_account_id, bachs_status').eq('provider', 'bachs');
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
  const dest = pickDestination(dests);
  if (dest) {
    if (dest.account_name) update.account_name = dest.account_name;
    if (dest.bank_name) update.bank_name = dest.bank_name;
    if (dest.account_number) update.account_number = dest.account_number;
  }

  // Claim the status change in one conditional update, so only one webhook sends the email.
  const prev = seller.bachs_status ?? null;
  let changed = false;
  if (prev !== state.status) {
    const { data: claimed } = await admin
      .from('sellers')
      .update({ bachs_status: state.status })
      .eq('id', seller.id)
      .or(prev === null ? 'bachs_status.is.null' : `bachs_status.eq.${prev}`)
      .select('id');
    changed = !!claimed?.length;
  }
  await admin.from('sellers').update(update).eq('id', seller.id);
  if (changed) {
    await sendVerificationEmail({ sellerId: seller.id, business: seller.business_name, from: prev, to: state.status }).catch((e) =>
      console.error('[verify email]', (e as Error).message)
    );
  }
  return state;
}

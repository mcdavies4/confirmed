import { createAdmin } from '@/lib/supabase/admin';
import { pushToUser } from '@/lib/push';
import { sendEmail, ownerEmail } from '@/lib/summary';
import { naira } from '@/lib/format';
import { payoutDestinations, pickDestination, toKobo } from '@/lib/bachs';

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

async function sellerByAccount(accountId: string) {
  const { data } = await createAdmin()
    .from('sellers')
    .select('id, business_name, bachs_account_id')
    .eq('bachs_account_id', accountId)
    .maybeSingle();
  return data;
}

async function bankLabel(accountId: string) {
  const d = pickDestination(await payoutDestinations(accountId).catch(() => []));
  if (!d) return 'your bank';
  const last4 = d.account_number ? String(d.account_number).slice(-4) : '';
  return `${d.bank_name ?? 'your bank'}${last4 ? ` ••${last4}` : ''}`;
}

/** Tell the admins by email. Never throws. */
export async function emailAdmins(subject: string, lines: string[]) {
  const to = adminEmails();
  if (!to.length) return;
  const appUrl = process.env.APP_URL || 'https://www.konfam.xyz';
  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:15px;line-height:1.5">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p><a href="${appUrl}/admin">Open Konfam admin</a></p></div>`;
  await sendEmail(to.join(','), subject, html).catch((e) => console.error('[admin email]', (e as Error).message));
}

type PayoutData = { withdrawal_id?: string; amount?: string; net_from_amount?: string; to_amount?: string; withdrawal_fee?: string; error?: string; reference?: string | null; session_id?: string | null };

/** payout.paid: tell the owner the money is on its way to their bank. */
export async function payoutPaid(accountId: string, d: PayoutData) {
  const seller = await sellerByAccount(accountId);
  if (!seller) return;
  // What reached the bank: net of the fee.
  const kobo = toKobo(d.to_amount) ?? toKobo(d.net_from_amount) ?? ((toKobo(d.amount) ?? 0) - (toKobo(d.withdrawal_fee) ?? 0));
  const bank = await bankLabel(accountId);
  await pushToUser(seller.id, {
    title: `${naira(kobo)} sent to ${bank}`,
    body: `Your Konfam payout is in your bank.${d.session_id ? ` Ref ${d.session_id}` : ''}`,
    url: '/money',
    tag: `payout-${d.withdrawal_id ?? ''}`,
  });
}

/** payout.failed: the money goes back to the shop's Bachs balance. Tell the owner and the admins. */
export async function payoutFailed(accountId: string, d: PayoutData) {
  const seller = await sellerByAccount(accountId);
  const kobo = toKobo(d.amount) ?? 0;
  const reason = d.error || "Bachs couldn't send this payout.";
  if (seller) {
    await pushToUser(seller.id, {
      title: `Payout of ${naira(kobo)} didn't go through`,
      body: 'Your money is safe in your Konfam balance. Check your payout bank on the Money page.',
      url: '/money',
      tag: `payout-${d.withdrawal_id ?? ''}`,
    });
  }
  const email = seller ? await ownerEmail(seller.id).catch(() => null) : null;
  await emailAdmins(`Payout failed: ${seller?.business_name ?? accountId} · ${naira(kobo)}`, [
    `A payout failed${seller ? ` for ${seller.business_name}` : ''}.`,
    `Amount: ${naira(kobo)} · Bachs account: ${accountId}${d.withdrawal_id ? ` · Payout: ${d.withdrawal_id}` : ''}`,
    `Reason from Bachs: ${reason}`,
    `The money is back in the shop's Bachs balance. Fix the bank, then press Retry payout on /admin.${email ? ` Owner: ${email}` : ''}`,
  ]);
}

/** payout_destination.rejected: the shop's bank can't be used. */
export async function destinationRejected(accountId: string) {
  const seller = await sellerByAccount(accountId);
  if (!seller) return;
  await pushToUser(seller.id, {
    title: "Bachs couldn't approve your payout bank",
    body: 'Open Money and add a bank account in your own or your business name.',
    url: '/money',
    tag: 'payout-bank',
  });
  await emailAdmins(`Payout bank rejected: ${seller.business_name}`, [
    `Bachs rejected the payout bank for ${seller.business_name} (${accountId}).`,
    'The owner has been told to add another bank on the Money page.',
  ]);
}

/** payout_destination.approved: payouts can start. */
export async function destinationApproved(accountId: string) {
  const seller = await sellerByAccount(accountId);
  if (!seller) return;
  await pushToUser(seller.id, {
    title: 'Your payout bank is approved',
    body: `Payouts from your sales now go to ${await bankLabel(accountId)}.`,
    url: '/money',
    tag: 'payout-bank',
  });
}

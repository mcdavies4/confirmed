import { createAdmin } from '@/lib/supabase/admin';
import { pushToUser } from '@/lib/push';
import { naira, shortName } from '@/lib/format';

/** Push "₦5,000 received" to the owner's phone(s). Owner user id === seller id. */
export async function notifySalePaid(saleId: string) {
  try {
    const { data: s } = await createAdmin()
      .from('sales')
      .select('id, seller_id, status, amount_kobo, paid_amount_kobo, payer_name, created_by, created_by_name')
      .eq('id', saleId)
      .maybeSingle();
    if (!s || s.status !== 'paid') return;

    const amount = naira(s.paid_amount_kobo ?? s.amount_kobo);
    const from = s.payer_name ? `from ${shortName(s.payer_name)}` : 'Payment confirmed';
    const by = s.created_by && s.created_by !== s.seller_id && s.created_by_name ? ` · taken by ${s.created_by_name}` : '';

    await pushToUser(s.seller_id, {
      title: `${amount} received`,
      body: `${from}${by}`,
      url: '/dashboard',
      tag: `sale-${s.id}`,
    });
  } catch {
    // Notifications must never break payment confirmation.
  }
}

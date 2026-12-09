import { createAdmin } from '@/lib/supabase/admin';
import { pushToUser } from '@/lib/push';
import { completeBillIfPaid } from '@/lib/bills';
import { naira, shortName } from '@/lib/format';

/** After a sale is paid: close its bill if fully paid, then push "₦5,000 received" to the owner. */
export async function notifySalePaid(saleId: string) {
  try {
    const { data: s } = await createAdmin()
      .from('sales')
      .select('id, seller_id, status, amount_kobo, paid_amount_kobo, payer_name, created_by, created_by_name, bill_id')
      .eq('id', saleId)
      .maybeSingle();
    if (!s || s.status !== 'paid') return;

    let billLine = '';
    if (s.bill_id) {
      const b = await completeBillIfPaid(s.bill_id);
      if (b) {
        billLine =
          b.bill.status === 'paid'
            ? ` · Bill of ${naira(b.bill.total_kobo)} complete ✓`
            : ` · Bill ${naira(b.paidKobo)} of ${naira(b.bill.total_kobo)}`;
      }
    }

    const amount = naira(s.paid_amount_kobo ?? s.amount_kobo);
    const from = s.payer_name ? `from ${shortName(s.payer_name)}` : 'Payment confirmed';
    const by = s.created_by && s.created_by !== s.seller_id && s.created_by_name ? ` · taken by ${s.created_by_name}` : '';

    await pushToUser(s.seller_id, {
      title: `${amount} received`,
      body: `${from}${by}${billLine}`,
      url: s.bill_id ? `/bill/${s.bill_id}` : '/dashboard',
      tag: `sale-${s.id}`,
    });
  } catch {
    // Notifications must never break payment confirmation.
  }
}

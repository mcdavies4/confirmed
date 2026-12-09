import { createAdmin } from '@/lib/supabase/admin';
import { verifyTransaction } from '@/lib/paystack';
import { notifySalePaid } from '@/lib/notify';

type Result = 'paid' | 'failed' | 'pending';

/**
 * Asks Paystack for the final status of a sale's reference and records it.
 * Used by the webhook and as a fallback when a webhook is late or missing.
 */
export async function settleSale(sale: { id: string; reference: string; amount_kobo: number }): Promise<Result> {
  const tx = await verifyTransaction(sale.reference);
  const admin = createAdmin();

  if (tx.status === 'success') {
    const ok = tx.amount >= sale.amount_kobo;
    const auth = tx.authorization ?? {};
    const { data } = await admin
      .from('sales')
      .update({
        status: ok ? 'paid' : 'failed',
        paid_amount_kobo: tx.amount,
        payer_name: auth.sender_name || auth.account_name || null,
        payer_bank: auth.sender_bank || auth.bank || null,
        paid_at: tx.paid_at ?? new Date().toISOString(),
      })
      .eq('id', sale.id)
      .neq('status', 'paid')
      .select('id');
    if (ok && data?.length) await notifySalePaid(sale.id);
    return ok ? 'paid' : 'failed';
  }

  if (tx.status === 'failed' || tx.status === 'reversed') {
    await admin.from('sales').update({ status: 'failed' }).eq('id', sale.id).eq('status', 'pending');
    return 'failed';
  }

  return 'pending';
}

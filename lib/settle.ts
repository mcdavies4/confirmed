import { createAdmin } from '@/lib/supabase/admin';
import { verifyTransaction, type VerifiedTransaction } from '@/lib/paystack';
import { notifySalePaid } from '@/lib/notify';

type Result = 'paid' | 'failed' | 'pending';

/**
 * Asks Paystack for the final status of a sale and records it. A sale can be paid by its one-time transfer
 * account (reference) or by checkout — card, USSD, bank app (alt_reference). Used by the webhook and as a
 * fallback when a webhook is late or missing.
 */
export async function settleSale(sale: { id: string; reference: string; amount_kobo: number }): Promise<Result> {
  const admin = createAdmin();
  let tx: VerifiedTransaction = await verifyTransaction(sale.reference);

  if (tx.status !== 'success') {
    const { data: row } = await admin.from('sales').select('alt_reference').eq('id', sale.id).maybeSingle();
    if (row?.alt_reference) {
      const alt = await verifyTransaction(row.alt_reference).catch(() => null);
      if (alt && alt.status === 'success') tx = alt;
    }
  }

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
        paid_channel: tx.channel ?? null,
        paid_at: tx.paid_at ?? new Date().toISOString(),
      })
      .eq('id', sale.id)
      .neq('status', 'paid')
      .select('id');
    if (ok && data?.length) await notifySalePaid(sale.id);
    return ok ? 'paid' : 'failed';
  }

  // Only the transfer account failing ends the sale; the customer may still pay another way.
  if ((tx.status === 'failed' || tx.status === 'reversed') && tx.reference === sale.reference) {
    const { data: row } = await admin.from('sales').select('alt_reference').eq('id', sale.id).maybeSingle();
    if (!row?.alt_reference) {
      await admin.from('sales').update({ status: 'failed' }).eq('id', sale.id).eq('status', 'pending');
      return 'failed';
    }
  }

  return 'pending';
}

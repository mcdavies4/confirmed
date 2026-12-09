import { createAdmin } from '@/lib/supabase/admin';
import { fromMajor, getCheckoutSession, getPayment } from '@/lib/bachs';
import { notifySalePaid } from '@/lib/notify';
import { completeBillIfPaid } from '@/lib/bills';

type Result = 'paid' | 'failed' | 'pending';

/** Fallback status check for a Bachs checkout. The signed webhook remains the primary confirmation path. */
export async function settleSale(sale: { id: string; reference: string; amount_kobo: number }): Promise<Result> {
  const admin = createAdmin();
  const { data: row } = await admin
    .from('sales')
    .select('id, seller_id, bachs_checkout_id, bill_id, status')
    .eq('id', sale.id)
    .maybeSingle();
  if (!row || row.status === 'paid') return row?.status === 'paid' ? 'paid' : 'pending';
  if (!row.bachs_checkout_id) return 'pending';

  const { data: seller } = await admin.from('sellers').select('bachs_account_id').eq('id', row.seller_id).maybeSingle();
  if (!seller?.bachs_account_id) return 'pending';
  const checkout = await getCheckoutSession(row.bachs_checkout_id);
  const paid = ['succeeded', 'paid'].includes(String(checkout.payment_status ?? '').toLowerCase()) || checkout.charge?.status === 'succeeded';
  if (paid) {
    const paymentCandidates = [checkout.charge?.id, checkout.charge?.payment_id].filter((value): value is string => typeof value === 'string' && value.length > 0);
    let paymentId: string | null = null;
    let payment = null;
    for (const candidate of [...new Set(paymentCandidates)]) {
      try { payment = await getPayment(candidate); paymentId = payment.payment_id ?? candidate; break; } catch { /* Try the other identifier returned by Bachs. */ }
    }
    const amount = fromMajor(payment?.amount_paid ?? payment?.amount ?? checkout.charge?.amount ?? checkout.amount);
    const currency = payment?.currency ?? checkout.charge?.currency ?? checkout.currency;
    const ok = currency === 'NGN' && amount >= sale.amount_kobo;
    const bankDetails = payment?.payment_method_details?.bank_transfer;
    const actualFee = payment?.fees?.amount ? fromMajor(payment.fees.amount) : null;
    const { data } = await admin.from('sales').update({
      status: ok ? 'paid' : 'failed',
      paid_amount_kobo: amount,
      payer_name: bankDetails?.sender_name ?? payment?.customer?.name ?? checkout.customer_details?.name ?? null,
      payer_bank: bankDetails?.sender_bank ?? null,
      paid_channel: String(payment?.payment_method ?? checkout.payment_method ?? '').toUpperCase().includes('CARD') ? 'card' : 'bank_transfer',
      bachs_payment_id: paymentId ?? null,
      bachs_fee_kobo: actualFee,
      bachs_fee_currency: payment?.fees?.currency ?? null,
      bachs_fee_paid_by: payment?.fee_paid_by ?? null,
      paid_at: payment?.completed_at ?? new Date().toISOString(),
    }).eq('id', sale.id).neq('status', 'paid').select('id');
    if (ok && data?.length) {
      await notifySalePaid(sale.id);
      if (row.bill_id) await completeBillIfPaid(row.bill_id);
    }
    return ok ? 'paid' : 'failed';
  }
  if (checkout.status === 'expired' || checkout.status === 'cancelled') {
    await admin.from('sales').update({ status: 'expired' }).eq('id', sale.id).eq('status', 'pending');
    return 'failed';
  }
  return 'pending';
}

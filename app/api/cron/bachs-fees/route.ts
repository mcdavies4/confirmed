import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { fromMajor, getPayment } from '@/lib/bachs';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdmin();
  const cutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const { data: sales, error } = await admin.from('sales')
    .select('id, bachs_payment_id, bachs_fee_kobo, bachs_fee_currency')
    .eq('status', 'paid')
    .not('bachs_payment_id', 'is', null)
    .is('bachs_fee_paid_by', null)
    .gte('paid_at', cutoff)
    .or(`bachs_fee_checked_at.is.null,bachs_fee_checked_at.lt.${new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString()}`)
    .order('bachs_fee_checked_at', { ascending: true, nullsFirst: true })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let checked = 0, updated = 0, failed = 0;
  for (const sale of sales ?? []) {
    if (!sale.bachs_payment_id) continue;
    checked++;
    try {
      const payment = await getPayment(sale.bachs_payment_id);
      const feeKobo = payment.fees?.amount != null ? fromMajor(payment.fees.amount) : sale.bachs_fee_kobo;
      const { error: updateError } = await admin.from('sales').update({
        bachs_fee_kobo: feeKobo,
        bachs_fee_currency: payment.fees?.currency ?? sale.bachs_fee_currency ?? null,
        bachs_fee_paid_by: payment.fee_paid_by ?? null,
        bachs_fee_checked_at: new Date().toISOString(),
      }).eq('id', sale.id);
      if (updateError) throw new Error(updateError.message);
      if (payment.fee_paid_by != null || feeKobo != null) updated++;
    } catch {
      failed++;
      await admin.from('sales').update({ bachs_fee_checked_at: new Date().toISOString() }).eq('id', sale.id);
    }
  }

  return NextResponse.json({ checked, updated, failed });
}

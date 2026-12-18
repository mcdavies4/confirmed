import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { settleSale, settleFromBachsEvent } from '@/lib/settle';
import { validBachsSignature } from '@/lib/bachs';
import { refreshBachsSeller } from '@/lib/bachsSeller';
import { confirmPlanPayment } from '@/lib/plan';
import { env } from '@/lib/env';
import { payoutPaid, payoutFailed, destinationRejected, destinationApproved } from '@/lib/payoutAlerts';

export const runtime = 'nodejs';

type BachsEvent = {
  id?: string;
  type?: string;
  account?: string;
  organization_id?: string;
  data?: {
    id?: string;
    withdrawal_id?: string;
    amount?: string;
    net_from_amount?: string;
    to_amount?: string;
    withdrawal_fee?: string;
    error?: string;
    session_id?: string | null;
    account?: string;
    charge_id?: string | null;
    charge?: { id?: string; [k: string]: unknown } | null;
    checkout_id?: string | null;
    reference?: string | null;
  };
};

/**
 * Bachs webhook. Set the endpoint's event_source to "all" so payments on shops' connected accounts arrive here.
 * Payment events are never trusted on their own: settleSale re-fetches the charge from Bachs.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  // One endpoint for the platform account and one for connected accounts can have different secrets.
  const secrets = [process.env.BACHS_WEBHOOK_SECRET, process.env.BACHS_CONNECT_WEBHOOK_SECRET].filter(Boolean) as string[];
  if (!secrets.length) env('BACHS_WEBHOOK_SECRET'); // throws a clear "missing env" error
  if (!secrets.some((s) => validBachsSignature(raw, request.headers, s.trim()))) {
    return NextResponse.json({ error: 'Bad signature' }, { status: 401 });
  }

  const event = JSON.parse(raw) as BachsEvent;
  const type = event.type ?? '';
  const d = event.data ?? {};

  try {
    if (type === 'collection.succeeded' || type === 'collection.failed' || type === 'checkout.completed') {
      const chargeId = d.charge_id ?? d.charge?.id ?? null;
      const admin = createAdmin();
      let sale: { id: string; reference: string; amount_kobo: number; status: string } | null = null;
      const cols = 'id, reference, amount_kobo, status';
      if (d.checkout_id) ({ data: sale } = await admin.from('sales').select(cols).eq('checkout_id', d.checkout_id).maybeSingle());
      if (!sale && d.reference) ({ data: sale } = await admin.from('sales').select(cols).eq('reference', d.reference).maybeSingle());
      if (!sale && chargeId) ({ data: sale } = await admin.from('sales').select(cols).eq('charge_id', chargeId).maybeSingle());
      if (sale && sale.status !== 'paid') {
        // Signed event with a succeeded charge: confirm at once. Anything unclear is re-checked with Bachs.
        const fast = d.charge
          ? await settleFromBachsEvent(sale, { account: event.account ?? event.organization_id ?? null, checkoutId: d.checkout_id ?? null, charge: d.charge }).catch(() => false)
          : false;
        if (!fast) await settleSale(sale, chargeId);
      }
      // Monthly plan payments are checkouts on Konfam's own account.
      if (!sale && (d.reference?.startsWith('KPLAN-') || d.checkout_id)) {
        await confirmPlanPayment({ checkoutId: d.checkout_id ?? null, reference: d.reference ?? null }, chargeId);
      }
    } else if (type === 'payout.paid' || type === 'payout.failed' || type === 'payout_destination.rejected' || type === 'payout_destination.approved') {
      // Shop payouts arrive on the connected-account webhook: the shop's account id is in account / organization_id.
      const accountId = event.account ?? event.organization_id ?? null;
      if (accountId) {
        // Alerts are best effort: a failed push or email must not make Bachs resend the event.
        const run =
          type === 'payout.paid' ? payoutPaid(accountId, d)
          : type === 'payout.failed' ? payoutFailed(accountId, d)
          : type === 'payout_destination.rejected' ? destinationRejected(accountId)
          : destinationApproved(accountId);
        await run.catch((e) => console.error('[payout alert]', type, (e as Error).message));
      }
    } else if (type === 'account.updated' || type === 'capability.updated' || type === 'account.tasks_requested') {
      const accountId = event.account ?? d.account ?? (d.id?.startsWith('acct_') ? d.id : null) ?? event.organization_id;
      if (accountId) await refreshBachsSeller({ accountId });
    }
  } catch (e) {
    console.error('[bachs webhook]', type, (e as Error).message);
    return NextResponse.json({ error: 'Retry later' }, { status: 500 }); // Bachs retries 5xx
  }

  return NextResponse.json({ ok: true });
}

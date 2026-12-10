import crypto from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { fromMajor, getCheckoutSession, getPayment, getConnectedAccount, getMyAccount } from '@/lib/bachs';
import { notifySalePaid } from '@/lib/notify';
import { completeBillIfPaid } from '@/lib/bills';
import { env } from '@/lib/env';

type BachsEvent = {
  id: string;
  type: string;
  created_at?: string;
  organization_id?: string;
  account?: string;
  data?: Record<string, any>;
};

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function eventAccountId(event: BachsEvent, data: Record<string, any>) {
  if (typeof event.account === 'string') return event.account;
  if (typeof data.account === 'string') return data.account;
  if (typeof data.account?.id === 'string') return data.account.id;
  return event.organization_id;
}

function validSignature(raw: string, headers: Headers) {
  const secret = env('BACHS_WEBHOOK_SECRET');
  const v2 = headers.get('x-bachs-signature-v2') ?? '';
  const legacySignature = headers.get('x-bachs-signature') ?? '';
  const legacyTimestamp = headers.get('x-bachs-timestamp') ?? '';
  let timestamp = '';
  let signatures: string[] = [];

  if (v2) {
    for (const part of v2.split(',')) {
      const [key, value] = part.trim().split('=', 2);
      if (key === 't') timestamp = value ?? '';
      if (key === 'v1' && value) signatures.push(value);
    }
  } else if (legacySignature && legacyTimestamp) {
    timestamp = legacyTimestamp;
    signatures = [legacySignature];
  }

  if (!/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  return signatures.some((signature) => safeEqual(expected, signature));
}

async function updatePaidSale(event: BachsEvent) {
  const data = event.data ?? {};
  const checkoutId = typeof data.checkout_id === 'string' ? data.checkout_id : null;
  if (!checkoutId) return;

  const isPaid = event.type === 'checkout.completed'
    ? ['paid', 'succeeded'].includes(String(data.payment_status ?? '').toLowerCase()) || data.charge?.status === 'succeeded'
    : event.type === 'collection.succeeded' && String(data.status ?? '').toLowerCase() === 'succeeded';
  if (!isPaid) return;

  const admin = createAdmin();
  const { data: sale, error: saleError } = await admin.from('sales')
    .select('id, seller_id, amount_kobo, status, bill_id, bachs_payment_id, bachs_fee_kobo, bachs_charge_model')
    .eq('bachs_checkout_id', checkoutId)
    .maybeSingle();
  if (saleError) throw new Error(saleError.message);
  if (!sale) return;
  if (sale.status === 'paid' && sale.bachs_payment_id && sale.bachs_fee_kobo != null) {
    if (sale.bill_id) await completeBillIfPaid(sale.bill_id);
    return;
  }
  const wasAlreadyPaid = sale.status === 'paid';

  const { data: seller, error: sellerError } = await admin.from('sellers').select('bachs_account_id').eq('id', sale.seller_id).maybeSingle();
  if (sellerError) throw new Error(sellerError.message);
  const eventAccount = eventAccountId(event, data);
  if (!seller?.bachs_account_id) throw new Error('Bachs merchant account is missing.');
  if (sale.bachs_charge_model === 'destination') {
    const platform = await getMyAccount();
    if (eventAccount && eventAccount !== platform.id) throw new Error('Bachs webhook platform account does not match this destination charge.');
  } else if (eventAccount && eventAccount !== seller.bachs_account_id) {
    throw new Error('Bachs webhook account does not match the merchant account for this sale.');
  }

  // The signed event confirms the collection. Retrieve the payment record for the
  // actual account-specific fee, payment rail and payer details when available.
  let checkoutDetails: Awaited<ReturnType<typeof getCheckoutSession>> | null = null;
  if (!data.charge?.id && !data.charge?.payment_id && !data.payment_id && !data.payment?.id && !data.payment?.payment_id) {
    try { checkoutDetails = await getCheckoutSession(checkoutId); } catch { /* Continue with the signed event. */ }
  }
  const paymentCandidates = [
    data.charge?.id,
    data.charge?.payment_id,
    data.payment_id,
    data.payment?.id,
    data.payment?.payment_id,
    checkoutDetails?.charge?.id,
    checkoutDetails?.charge?.payment_id,
  ].filter((value): value is string => typeof value === 'string' && value.length > 0);
  let paymentId = '';
  let paymentDetails: Awaited<ReturnType<typeof getPayment>> | null = null;
  for (const candidate of [...new Set(paymentCandidates)]) {
    try {
      paymentDetails = await getPayment(candidate);
      paymentId = paymentDetails.payment_id ?? candidate;
      break;
    } catch { /* Bachs has used both charge and payment identifiers across API surfaces; try the next documented ID. */ }
  }
  if (!paymentDetails && !checkoutDetails) {
    try {
      checkoutDetails = await getCheckoutSession(checkoutId);
      const fallbackIds = [checkoutDetails.charge?.id, checkoutDetails.charge?.payment_id].filter((value): value is string => typeof value === 'string' && value.length > 0);
      for (const candidate of [...new Set(fallbackIds)]) {
        try { paymentDetails = await getPayment(candidate); paymentId = paymentDetails.payment_id ?? candidate; break; } catch { /* Keep the signed event as the source of truth. */ }
      }
    } catch { /* Continue with the signed event. */ }
  }

  const amount = fromMajor(data.charge?.amount ?? data.amount ?? paymentDetails?.amount_paid ?? paymentDetails?.amount ?? checkoutDetails?.charge?.amount ?? checkoutDetails?.amount);
  const currency = String(data.charge?.currency ?? data.currency ?? paymentDetails?.currency ?? checkoutDetails?.charge?.currency ?? checkoutDetails?.currency ?? '').toUpperCase();
  const ok = currency === 'NGN' && amount >= sale.amount_kobo;
  const bankDetails = data.payment_method_details?.bank_transfer ?? paymentDetails?.payment_method_details?.bank_transfer ?? {};
  const method = String(data.payment_method ?? data.charge?.payment_method ?? data.payment_method_details?.type ?? paymentDetails?.payment_method ?? checkoutDetails?.payment_method ?? '').toUpperCase();
  const payerName = bankDetails.sender_name ?? data.customer_details?.name ?? paymentDetails?.customer?.name ?? checkoutDetails?.customer_details?.name ?? null;
  const actualFee = paymentDetails?.fees?.amount != null ? fromMajor(paymentDetails.fees.amount) : null;

  const { data: updated, error: updateError } = await admin.from('sales').update({
    status: ok ? 'paid' : 'failed',
    paid_amount_kobo: amount,
    payer_name: payerName,
    payer_bank: bankDetails.sender_bank ?? null,
    paid_channel: method.includes('CARD') ? 'card' : 'bank_transfer',
    bachs_payment_id: paymentId || null,
    bachs_fee_kobo: actualFee,
    bachs_fee_currency: paymentDetails?.fees?.currency ?? null,
    bachs_fee_paid_by: paymentDetails?.fee_paid_by ?? null,
    paid_at: paymentDetails?.completed_at ?? event.created_at ?? new Date().toISOString(),
  }).eq('id', sale.id).select('id');
  if (updateError) throw new Error(updateError.message);

  if (ok && updated?.length) {
    if (!wasAlreadyPaid) await notifySalePaid(sale.id);
    if (sale.bill_id) await completeBillIfPaid(sale.bill_id);
  }
}

async function handleAccountEvent(event: BachsEvent) {
  const data = event.data ?? {};
  const accountId = eventAccountId(event, data);
  if (!accountId) return;

  const admin = createAdmin();
  const { data: seller, error: sellerError } = await admin.from('sellers').select('id').eq('bachs_account_id', accountId).maybeSingle();
  if (sellerError) throw new Error(sellerError.message);
  if (!seller) return;

  if (event.type === 'capability.updated') {
    const capability = String(data.capability ?? '');
    const status = String(data.status ?? 'pending');
    const patch: Record<string, unknown> = {};
    if (capability === 'bank_transfer') patch.bachs_bank_transfer_status = status;
    if (capability === 'payouts') patch.bachs_payouts_status = status;
    if (capability === 'transfers') patch.bachs_transfers_status = status;
    if (capability === 'ngn_card_collection') patch.bachs_card_status = status;
    if (Object.keys(patch).length) {
      const { error } = await admin.from('sellers').update(patch).eq('id', seller.id);
      if (error) throw new Error(error.message);
    }
    return;
  }

  if (event.type === 'account.updated' || event.type === 'account.tasks_requested') {
    const requirements = data.requirements ?? data.account?.requirements ?? {};
    let outstanding = Array.isArray(data.outstanding) ? data.outstanding : Array.isArray(requirements.currently_due) ? requirements.currently_due : null;
    if (!outstanding) {
      const account = await getConnectedAccount(accountId);
      outstanding = account.requirements?.currently_due ?? null;
    }
    if (!outstanding) return;
    const { error } = await admin.from('sellers').update({
      bachs_onboarding_status: outstanding.length ? 'action_required' : 'submitted',
      ...(outstanding.length ? {} : { bachs_onboarding_completed_at: new Date().toISOString() }),
    }).eq('id', seller.id);
    if (error) throw new Error(error.message);
  }
}

async function handlePayoutEvent(event: BachsEvent) {
  const data = event.data ?? {};
  const accountId = eventAccountId(event, data);
  if (!accountId) return;

  const admin = createAdmin();
  const { data: seller, error: sellerError } = await admin.from('sellers').select('id').eq('bachs_account_id', accountId).maybeSingle();
  if (sellerError) throw new Error(sellerError.message);
  if (!seller) return;

  const payoutId = String(data.id ?? data.payout_id ?? data.payout?.id ?? '');
  if (!payoutId) return;
  const { data: previous, error: previousError } = await admin.from('bachs_payouts').select('status').eq('id', payoutId).maybeSingle();
  if (previousError) throw new Error(previousError.message);
  if (previous?.status === 'paid' || previous?.status === 'failed') return;

  const amount = fromMajor(data.amount ?? data.payout?.amount);
  const fee = fromMajor(data.fee ?? data.payout?.fee);
  const totalDebited = fromMajor(data.total_debited ?? data.payout?.total_debited);
  const status = event.type === 'payout.paid' ? 'paid' : event.type === 'payout.failed' ? 'failed' : 'processing';
  const destination = data.destination?.id ?? data.destination ?? data.payout?.destination?.id ?? data.payout?.destination ?? null;
  const { error } = await admin.from('bachs_payouts').upsert({
    id: payoutId,
    seller_id: seller.id,
    status,
    amount_kobo: amount || null,
    fee_kobo: fee || null,
    total_debited_kobo: totalDebited || null,
    currency: String(data.currency ?? data.payout?.currency ?? 'NGN'),
    reference: data.reference ?? data.payout?.reference ?? null,
    destination_id: destination ? String(destination) : null,
    failure_reason: data.failure_reason ?? data.payout?.failure_reason ?? null,
    paid_at: status === 'paid' ? (event.created_at ?? new Date().toISOString()) : null,
    updated_at: new Date().toISOString(),
    raw_payload: event,
  }, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers)) return NextResponse.json({ error: 'Invalid Bachs signature' }, { status: 401 });

  let event: BachsEvent;
  try { event = JSON.parse(raw) as BachsEvent; } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!event.id || !event.type) return NextResponse.json({ error: 'Missing event id or type' }, { status: 400 });

  const admin = createAdmin();
  const { data: prior, error: priorError } = await admin.from('bachs_webhook_events').select('status, updated_at').eq('id', event.id).maybeSingle();
  if (priorError) return NextResponse.json({ error: priorError.message }, { status: 500 });
  if (prior?.status === 'processed') return NextResponse.json({ received: true, duplicate: true });
  if (prior?.status === 'processing' && Date.now() - Date.parse(prior.updated_at) < 5 * 60_000) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  const { error: eventError } = await admin.from('bachs_webhook_events').upsert({
    id: event.id,
    event_type: event.type,
    status: 'processing',
    payload: event,
    error: null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  if (eventError) return NextResponse.json({ error: eventError.message }, { status: 500 });

  after(async () => {
    let lastError = 'Unknown Bachs webhook processing error';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (event.type === 'checkout.completed' || event.type === 'collection.succeeded') await updatePaidSale(event);
        if (event.type === 'checkout.expired') {
          const checkoutId = event.data?.checkout_id;
          if (checkoutId) {
            const { error } = await admin.from('sales').update({ status: 'expired' }).eq('bachs_checkout_id', checkoutId).eq('status', 'pending');
            if (error) throw new Error(error.message);
          }
        }
        if (event.type === 'account.updated' || event.type === 'account.tasks_requested' || event.type === 'capability.updated') await handleAccountEvent(event);
        if (event.type === 'payout.created' || event.type === 'payout.paid' || event.type === 'payout.failed') await handlePayoutEvent(event);
        const { error } = await admin.from('bachs_webhook_events').update({ status: 'processed', processed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', event.id);
        if (error) throw new Error(error.message);
        return;
      } catch (e) {
        lastError = (e as Error).message;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
      }
    }
    await admin.from('bachs_webhook_events').update({ status: 'failed', error: lastError, updated_at: new Date().toISOString() }).eq('id', event.id);
  });

  return NextResponse.json({ received: true });
}

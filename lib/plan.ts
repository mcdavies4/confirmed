import crypto from 'node:crypto';
import { createAdmin } from '@/lib/supabase/admin';
import { bachs, chargeIdOf, getCheckout, getPayment, toKobo, toNaira } from '@/lib/bachs';
import { pricingConfig } from '@/lib/pricing';

const PAID = new Set(['succeeded', 'paid', 'accepted', 'overpaid', 'completed']);
export const PLAN_DAYS = 30;

export const planActive = (until: string | null | undefined) => !!until && Date.parse(until) > Date.now();

/**
 * Owner pays the monthly plan. This checkout is on Konfam's own Bachs account (no X-Account-Id):
 * it's Konfam's revenue, not the shop's sales money.
 */
export async function startPlanCheckout(o: { sellerId: string; email: string; appUrl: string }) {
  const amount = pricingConfig('bachs').planMonthlyKobo;
  if (amount <= 0) throw new Error('Monthly plan is not offered right now');
  const reference = `KPLAN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const co = await bachs<{ checkout_id: string; checkout_url: string }>('/v1/checkout-sessions', {
    body: {
      pricing: { currency: 'NGN', amount: toNaira(amount), price_type: 'fixed' },
      billing_currency: 'NGN',
      payment_method_types: ['NGN_BANK_TRANSFER', 'NGN_CARD'],
      reference,
      metadata: { kind: 'konfam_plan', seller_id: o.sellerId },
      expires_in_minutes: 60,
      customer: { email: o.email },
      success_url: `${o.appUrl}/api/plan/confirm?ref=${reference}`,
      cancel_url: `${o.appUrl}/settings`,
    },
    idempotencyKey: `plan-${reference}`,
  });
  await createAdmin()
    .from('plan_payments')
    .insert({ seller_id: o.sellerId, reference, checkout_id: co.checkout_id, amount_kobo: amount });
  return co.checkout_url;
}

/** Verifies a plan payment with Bachs and, if paid, adds 30 days to the shop's plan. Safe to call repeatedly. */
export async function confirmPlanPayment(by: { reference?: string | null; checkoutId?: string | null }, hintChargeId?: string | null) {
  const admin = createAdmin();
  let q = admin.from('plan_payments').select('id, seller_id, checkout_id, amount_kobo, status');
  q = by.checkoutId ? q.eq('checkout_id', by.checkoutId) : q.eq('reference', by.reference ?? '');
  const { data: pp } = await q.maybeSingle();
  if (!pp || !pp.checkout_id) return 'unknown';
  if (pp.status === 'paid') return 'paid';

  const ids = new Set<string>();
  if (hintChargeId) ids.add(hintChargeId);
  const co = await getCheckout(null, pp.checkout_id).catch(() => null);
  const linked = chargeIdOf(co);
  if (linked) ids.add(linked);

  let paid = String(co?.status ?? '').toLowerCase() === 'completed';
  for (const id of ids) {
    if (paid) break;
    const p = await getPayment(null, id).catch(() => null);
    if (!p || (p.checkout_id && p.checkout_id !== pp.checkout_id)) continue;
    paid = PAID.has(String(p.status ?? '').toLowerCase()) && (toKobo(p.amount_paid ?? p.amount) ?? 0) >= pp.amount_kobo;
  }
  if (!paid) return 'pending';

  // Mark paid first so a retried webhook can't add 30 days twice.
  const { data: won } = await admin
    .from('plan_payments')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', pp.id)
    .neq('status', 'paid')
    .select('id');
  if (!won?.length) return 'paid';

  const { data: seller } = await admin.from('sellers').select('plan_until').eq('id', pp.seller_id).maybeSingle();
  const from = planActive(seller?.plan_until) ? Date.parse(seller!.plan_until as string) : Date.now();
  await admin
    .from('sellers')
    .update({ plan_until: new Date(from + PLAN_DAYS * 86_400_000).toISOString() })
    .eq('id', pp.seller_id);
  return 'paid';
}

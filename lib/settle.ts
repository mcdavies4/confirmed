import { createAdmin } from '@/lib/supabase/admin';
import { verifyTransaction, type VerifiedTransaction } from '@/lib/paystack';
import { chargeIdOf, getCheckout, getPayment, payoutAvailable, toKobo } from '@/lib/bachs';
import { notifySalePaid } from '@/lib/notify';

type Result = 'paid' | 'failed' | 'pending';

// Polling screens (cashier, counter, customer link) can all ask about the same sale at once.
// For those polls (opts.poll), ask the provider at most once every few seconds per sale. Webhooks always go through.
const lastAsked = new Map<string, number>();
const ASK_EVERY_MS = 4000;

/**
 * Asks the payment provider for the final status of a sale and records it. Used by webhooks and as a
 * fallback when a webhook is late or missing. Never trusts a webhook body or the customer on its own.
 * `hintChargeId` is a charge id from a Bachs webhook; it is re-fetched from Bachs before use.
 */
export async function settleSale(
  sale: { id: string; reference: string; amount_kobo: number },
  hintChargeId?: string | null,
  opts?: { poll?: boolean }
): Promise<Result> {
  const admin = createAdmin();
  const { data: row } = await admin
    .from('sales')
    .select('id, provider, seller_id, reference, amount_kobo, status, checkout_id, charge_id, alt_reference')
    .eq('id', sale.id)
    .maybeSingle();
  if (!row) return 'pending';
  if (row.status === 'paid') return 'paid';
  if (opts?.poll) {
    const now = Date.now();
    if (now - (lastAsked.get(row.id) ?? 0) < ASK_EVERY_MS) return 'pending';
    lastAsked.set(row.id, now);
    if (lastAsked.size > 5000) lastAsked.clear();
  }
  return row.provider === 'bachs' ? settleBachs(row, hintChargeId ?? null) : settlePaystack(row);
}

type Row = {
  id: string;
  provider: string;
  seller_id: string;
  reference: string;
  amount_kobo: number;
  status: string;
  checkout_id: string | null;
  charge_id: string | null;
  alt_reference: string | null;
};

async function markPaid(id: string, fields: Record<string, unknown>) {
  const { data } = await createAdmin()
    .from('sales')
    .update({ status: 'paid', ...fields })
    .eq('id', id)
    .neq('status', 'paid')
    .select('id');
  if (data?.length) await notifySalePaid(id);
  return !!data?.length;
}

async function markFailed(id: string, fields: Record<string, unknown> = {}) {
  await createAdmin().from('sales').update({ status: 'failed', ...fields }).eq('id', id).eq('status', 'pending');
}

// ---------------- Bachs ----------------

/**
 * Fast path for a signed Bachs webhook that already carries a succeeded charge. The signature proves Bachs sent it,
 * so the sale is marked paid straight away (screens flip through Realtime), then the payer's name and bank are
 * filled in and the owner is pushed. Returns false when the event doesn't clearly match, so the caller re-checks with Bachs.
 */
export async function settleFromBachsEvent(
  sale: { id: string; amount_kobo: number },
  ev: { account: string | null; checkoutId: string | null; charge: any }
): Promise<boolean> {
  const c = ev.charge;
  if (!c?.id || !ev.account || !ev.checkoutId) return false;
  const admin = createAdmin();
  const { data: row } = await admin
    .from('sales')
    .select('id, seller_id, status, checkout_id, provider')
    .eq('id', sale.id)
    .maybeSingle();
  if (!row || row.provider !== 'bachs' || row.status === 'paid' || row.checkout_id !== ev.checkoutId) return false;
  const { data: seller } = await admin.from('sellers').select('bachs_account_id').eq('id', row.seller_id).maybeSingle();
  if (!seller?.bachs_account_id || seller.bachs_account_id !== ev.account) return false;
  if (c.organization_id && c.organization_id !== ev.account) return false;

  const status = String(c.status ?? '').toLowerCase();
  const paidKobo = toKobo(c.amount_paid ?? c.amount) ?? 0;
  if (!PAID.has(status) || paidKobo < sale.amount_kobo || String(c.currency ?? 'NGN').toUpperCase() !== 'NGN') return false;

  const { data: done } = await admin
    .from('sales')
    .update({ status: 'paid', charge_id: c.id, paid_amount_kobo: paidKobo, paid_at: c.updated_at ?? new Date().toISOString() })
    .eq('id', row.id)
    .neq('status', 'paid')
    .select('id');
  if (!done?.length) return true; // someone else marked it paid a moment earlier

  // Payer details: wait briefly so the push can say who paid, but never hold the push up for long.
  const details = (async () => {
    const p = await getPayment(ev.account, c.id);
    const d = p?.payment_method_details ?? {};
    const bt = d.bank_transfer ?? {};
    await admin
      .from('sales')
      .update({
        payer_name: bt.sender_name ?? p?.customer?.name ?? null,
        payer_bank: bt.sender_bank ?? (d.card?.brand ? `${d.card.brand} ••${d.card.last4 ?? ''}` : null),
        paid_channel: d.type ?? (p?.payment_method ? String(p.payment_method).toLowerCase() : null),
      })
      .eq('id', row.id);
  })().catch(() => null);
  await Promise.race([details, new Promise((r) => setTimeout(r, 1200))]);
  await notifySalePaid(row.id);
  await details;
  if (process.env.BACHS_INSTANT_PAYOUT === 'true') {
    const { data: s } = await admin.from('sales').select('reference').eq('id', row.id).maybeSingle();
    if (s) await payoutAvailable(ev.account, `CNF-PO-${s.reference}`).catch(() => null);
  }
  return true;
}

const PAID = new Set(['succeeded', 'paid', 'accepted', 'overpaid']);
const DEAD = new Set(['failed', 'expired', 'cancelled', 'canceled']);

async function settleBachs(row: Row, hintChargeId: string | null): Promise<Result> {
  const admin = createAdmin();
  const { data: seller } = await admin.from('sellers').select('bachs_account_id').eq('id', row.seller_id).maybeSingle();
  const acct = seller?.bachs_account_id;
  if (!acct || !row.checkout_id) return 'pending';

  // Charges that could belong to this sale: the webhook's, the stored transfer charge, and whatever the checkout links to.
  const candidates = new Set<string>();
  if (hintChargeId) candidates.add(hintChargeId);
  if (row.charge_id) candidates.add(row.charge_id);
  let checkout: any = null;
  try {
    checkout = await getCheckout(acct, row.checkout_id);
    const linked = chargeIdOf(checkout);
    if (linked) candidates.add(linked);
  } catch {
    /* fall through to charges we know */
  }

  let sawFailure = false;
  for (const chargeId of candidates) {
    const p = await getPayment(acct, chargeId).catch(() => null);
    if (!p) continue;
    // A charge only counts if it belongs to this sale's checkout.
    const belongs = p.checkout_id === row.checkout_id || p.reference === row.reference || chargeId === row.charge_id;
    if (!belongs) continue;

    const status = String(p.status ?? '').toLowerCase();
    const paidKobo = toKobo(p.amount_paid ?? p.amount) ?? 0;
    if (PAID.has(status) && paidKobo >= row.amount_kobo) {
      const d = p.payment_method_details ?? {};
      const bt = d.bank_transfer ?? {};
      const ok = await markPaid(row.id, {
        charge_id: chargeId,
        paid_amount_kobo: paidKobo,
        payer_name: bt.sender_name ?? p.customer?.name ?? null,
        payer_bank: bt.sender_bank ?? (d.card?.brand ? `${d.card.brand} ••${d.card.last4 ?? ''}` : null),
        paid_channel: d.type ?? (p.payment_method ? String(p.payment_method).toLowerCase() : null),
        paid_at: p.updated_at ?? new Date().toISOString(),
      });
      if (ok && process.env.BACHS_INSTANT_PAYOUT === 'true') {
        // Optional: push the shop's available balance to its bank straight away. Never blocks the sale.
        await payoutAvailable(acct, `CNF-PO-${row.reference}`).catch((e) => console.warn('[bachs] instant payout:', e.message));
      }
      return 'paid';
    }
    if (status === 'underpaid' || (PAID.has(status) && paidKobo < row.amount_kobo)) {
      // Wrong amount: never release goods. Bachs handles returning the money to the sender.
      await markFailed(row.id, { charge_id: chargeId, paid_amount_kobo: paidKobo });
      return 'failed';
    }
    if (DEAD.has(status)) sawFailure = true;
  }

  // A failed card attempt leaves the checkout open for another try, and an expired checkout is
  // closed off by the normal sale-expiry check, so anything else stays pending here.
  void sawFailure;
  return 'pending';
}

// ---------------- Paystack ----------------
async function settlePaystack(row: Row): Promise<Result> {
  let tx: VerifiedTransaction = await verifyTransaction(row.reference);

  if (tx.status !== 'success' && row.alt_reference) {
    const alt = await verifyTransaction(row.alt_reference).catch(() => null);
    if (alt && alt.status === 'success') tx = alt;
  }

  if (tx.status === 'success') {
    const ok = tx.amount >= row.amount_kobo;
    const auth = tx.authorization ?? {};
    const fields = {
      paid_amount_kobo: tx.amount,
      payer_name: auth.sender_name || auth.account_name || null,
      payer_bank: auth.sender_bank || auth.bank || null,
      paid_channel: tx.channel ?? null,
      paid_at: tx.paid_at ?? new Date().toISOString(),
    };
    if (ok) await markPaid(row.id, fields);
    else await createAdmin().from('sales').update({ status: 'failed', ...fields }).eq('id', row.id).neq('status', 'paid');
    return ok ? 'paid' : 'failed';
  }

  // Only the transfer account failing ends the sale; the customer may still pay another way.
  if ((tx.status === 'failed' || tx.status === 'reversed') && tx.reference === row.reference && !row.alt_reference) {
    await markFailed(row.id);
    return 'failed';
  }
  return 'pending';
}

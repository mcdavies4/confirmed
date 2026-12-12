import crypto from 'node:crypto';
import { createAdmin } from '@/lib/supabase/admin';
import { chargeBankTransfer } from '@/lib/paystack';
import { createSaleCheckout, transferInstructions } from '@/lib/bachs';
import { newReference, type Sale } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';
import { planActive } from '@/lib/plan';

/** Konfam's cut: nothing on the monthly plan, nothing on small sales, otherwise % with a cap. */
function konfamFee(o: { seller: { plan_until?: string | null }; amountKobo: number }, provider: 'bachs' | 'paystack') {
  return planActive(o.seller.plan_until) ? 0 : platformFee(o.amountKobo, pricingConfig(provider));
}

export const SELLER_CHARGE_COLS = 'id, business_name, subaccount_code, provider, bachs_account_id, bachs_ready, plan_until';

export type SellerForCharge = {
  id: string;
  business_name: string;
  subaccount_code: string | null;
  provider?: string | null;
  bachs_account_id?: string | null;
  bachs_ready?: boolean | null;
  plan_until?: string | null;
};

type Input = {
  seller: SellerForCharge;
  amountKobo: number;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  deviceId?: string | null;
  billId?: string | null;
  items?: unknown;
};

/** Creates a payment for the sale with the shop's provider (Bachs or Paystack) and records it. Throws on failure. */
export async function createSaleCharge(o: Input): Promise<Sale> {
  return o.seller.provider === 'bachs' ? createBachsSale(o) : createPaystackSale(o);
}

function base(o: Input) {
  return {
    seller_id: o.seller.id,
    created_by: o.createdBy,
    created_by_name: o.createdByName,
    device_id: o.deviceId ?? null,
    bill_id: o.billId ?? null,
    items: o.items ?? null,
    amount_kobo: o.amountKobo,
    note: o.note,
    status: 'pending',
  };
}

const minutes = () => Number(process.env.SALE_EXPIRY_MINUTES ?? '30') || 30;
const walkinEmail = (reference: string) =>
  `walkin+${reference.toLowerCase()}@${process.env.CUSTOMER_EMAIL_DOMAIN || 'confirmed.ng'}`;

async function insertSale(row: Record<string, unknown>): Promise<Sale> {
  const { data, error } = await createAdmin().from('sales').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return data as Sale;
}

// ---------------- Bachs ----------------
async function createBachsSale(o: Input): Promise<Sale> {
  if (!o.seller.bachs_account_id) throw new Error('This business is not connected to Bachs yet.');
  if (!o.seller.bachs_ready) {
    throw new Error('Bachs is still verifying this business. The owner should open Confirmed and tap “Finish verification”.');
  }

  const id = crypto.randomUUID();
  const reference = newReference();
  const appUrl = process.env.APP_URL || 'https://www.konfam.xyz';
  const back = o.billId ? `${appUrl}/b/${o.billId}?done=${id}` : `${appUrl}/pay/${id}?done=1`;

  const co = await createSaleCheckout({
    accountId: o.seller.bachs_account_id,
    amountKobo: o.amountKobo,
    platformFeeKobo: konfamFee(o, 'bachs'),
    reference,
    saleId: id,
    email: walkinEmail(reference),
    minutes: minutes(),
    successUrl: back,
    metadata: { seller_id: o.seller.id, cashier: o.createdByName ?? '', bill_id: o.billId ?? '' },
  });

  // One-time account number to show at the counter. If Bachs won't give one, the QR/hosted checkout still works.
  const t = await transferInstructions(co.checkout_url);
  const payAmount = t?.amount_expected_kobo && t.amount_expected_kobo !== o.amountKobo ? t.amount_expected_kobo : null;

  return insertSale({
    ...base(o),
    id,
    provider: 'bachs',
    reference,
    checkout_id: co.checkout_id,
    checkout_url: co.checkout_url,
    charge_id: t?.charge_id ?? null,
    pay_bank: t?.bank_name ?? null,
    pay_account_number: t?.account_number ?? null,
    pay_account_name: t?.account_name ?? o.seller.business_name,
    pay_amount_kobo: payAmount,
    expires_at: t?.expires_at ?? co.expires_at ?? new Date(Date.now() + minutes() * 60_000).toISOString(),
  });
}

// ---------------- Paystack (shops created before the switch) ----------------
async function createPaystackSale(o: Input): Promise<Sale> {
  if (!o.seller.subaccount_code) throw new Error('This business has no Paystack account.');
  const reference = newReference();
  const expiresAt = new Date(Date.now() + minutes() * 60_000).toISOString();
  const cfg = pricingConfig('paystack');

  const charge = await chargeBankTransfer({
    email: walkinEmail(reference),
    amountKobo: o.amountKobo,
    reference,
    subaccount: o.seller.subaccount_code,
    bearer: cfg.feeBearer,
    expiresAt,
    transactionChargeKobo: konfamFee(o, 'paystack'),
    metadata: { seller_id: o.seller.id, created_by: o.createdBy, cashier: o.createdByName, bill_id: o.billId ?? null },
  });

  if (!charge.account_number) {
    throw new Error(charge.display_text || 'Paystack did not return an account number. Is Pay with Transfer enabled?');
  }

  return insertSale({
    ...base(o),
    provider: 'paystack',
    reference,
    pay_bank: charge.bank?.name ?? 'Bank',
    pay_account_number: charge.account_number,
    pay_account_name: charge.account_name ?? o.seller.business_name,
    expires_at: charge.account_expires_at ?? expiresAt,
  });
}

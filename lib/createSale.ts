import { createAdmin } from '@/lib/supabase/admin';
import { chargeBankTransfer } from '@/lib/paystack';
import { newReference, type Sale } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';

export type SellerForCharge = { id: string; business_name: string; subaccount_code: string };

/** Creates a one-time Paystack transfer account and records the sale. Throws on failure. */
export async function createSaleCharge(o: {
  seller: SellerForCharge;
  amountKobo: number;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  deviceId?: string | null;
  billId?: string | null;
  items?: unknown;
}): Promise<Sale> {
  const reference = newReference();
  const minutes = Number(process.env.SALE_EXPIRY_MINUTES ?? '30') || 30;
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const domain = process.env.CUSTOMER_EMAIL_DOMAIN || 'confirmed.ng';
  const cfg = pricingConfig();

  const charge = await chargeBankTransfer({
    email: `walkin+${reference.toLowerCase()}@${domain}`,
    amountKobo: o.amountKobo,
    reference,
    subaccount: o.seller.subaccount_code,
    bearer: cfg.feeBearer,
    expiresAt,
    transactionChargeKobo: platformFee(o.amountKobo, cfg),
    metadata: { seller_id: o.seller.id, created_by: o.createdBy, cashier: o.createdByName, bill_id: o.billId ?? null },
  });

  if (!charge.account_number) {
    throw new Error(charge.display_text || 'Paystack did not return an account number. Is Pay with Transfer enabled?');
  }

  const { data, error } = await createAdmin()
    .from('sales')
    .insert({
      seller_id: o.seller.id,
      created_by: o.createdBy,
      created_by_name: o.createdByName,
      device_id: o.deviceId ?? null,
      bill_id: o.billId ?? null,
      items: o.items ?? null,
      amount_kobo: o.amountKobo,
      note: o.note,
      reference,
      status: 'pending',
      pay_bank: charge.bank?.name ?? 'Bank',
      pay_account_number: charge.account_number,
      pay_account_name: charge.account_name ?? o.seller.business_name,
      expires_at: charge.account_expires_at ?? expiresAt,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Sale;
}

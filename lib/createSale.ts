import { randomUUID } from 'node:crypto';
import { createAdmin } from '@/lib/supabase/admin';
import { createBankTransferCheckout } from '@/lib/bachs';
import { newReference, type Sale } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';

export type SellerForCharge = {
  id: string;
  business_name: string;
  bachs_account_id: string | null;
  bachs_bank_transfer_status?: string | null;
  bachs_payouts_status?: string | null;
  bachs_card_status?: string | null;
  bachs_payment_model?: 'direct' | 'destination' | null;
};

/** Creates a Bachs-hosted NGN checkout for this exact sale. */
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
  if (!o.seller.bachs_account_id) throw new Error('This business has not connected its Bachs payment account. Ask the owner to finish Bachs setup in Settings.');
  if (o.seller.bachs_payouts_status !== 'active' || (o.seller.bachs_payment_model === 'destination' && o.seller.bachs_transfers_status !== 'active')) {
    throw new Error('Your Bachs payout setup is not active yet. Complete the short payout verification before accepting payments.');
  }

  const saleId = randomUUID();
  const reference = newReference();
  const minutes = Math.min(30, Math.max(1, Number(process.env.SALE_EXPIRY_MINUTES ?? '30') || 30));
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const cfg = pricingConfig();
  const origin = process.env.APP_URL || 'https://confirmed-chi.vercel.app';
  const checkout = await createBankTransferCheckout({
    accountId: o.seller.bachs_account_id,
    chargeModel: o.seller.bachs_payment_model === 'destination' ? 'destination' : 'direct',
    saleId,
    reference,
    amountKobo: o.amountKobo,
    platformFeeKobo: platformFee(o.amountKobo, cfg),
    successUrl: `${origin}/pay/${saleId}`,
    cancelUrl: `${origin}/pay/${saleId}?cancelled=1`,
    expiresInMinutes: minutes,
    paymentMethodTypes: o.seller.bachs_card_status === 'active' ? ['NGN_BANK_TRANSFER', 'NGN_CARD'] : ['NGN_BANK_TRANSFER'],
    metadata: {
      confirmed_sale_id: saleId,
      confirmed_seller_id: o.seller.id,
      created_by: o.createdBy,
      cashier: o.createdByName,
      bill_id: o.billId ?? null,
    },
  });

  if (!checkout.checkout_id || !checkout.checkout_url) throw new Error('Bachs did not return a valid checkout session.');
  const { data, error } = await createAdmin()
    .from('sales')
    .insert({
      id: saleId,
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
      pay_bank: null,
      pay_account_number: null,
      pay_account_name: null,
      expires_at: checkout.expires_at ?? expiresAt,
      alt_reference: reference,
      alt_checkout_url: checkout.checkout_url,
      bachs_checkout_id: checkout.checkout_id,
      bachs_charge_model: o.seller.bachs_payment_model === 'destination' ? 'destination' : 'direct',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Sale;
}

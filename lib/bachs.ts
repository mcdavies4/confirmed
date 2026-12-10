import { env } from '@/lib/env';

export type BachsAccount = {
  id: string;
  name?: string;
  display_name?: string;
  country?: string;
  entity_type?: string;
  capabilities?: Record<string, { status?: string; requested?: boolean; status_details?: unknown }>;
  requirements?: { currently_due?: string[]; eventually_due?: string[]; past_due?: string[]; pending_verification?: string[]; errors?: unknown[]; outstanding?: string[] };
  is_active?: boolean;
  liveness_owed?: boolean;
  fee_handling?: 'account_pays_fee' | 'customer_pays_fee';
  balance_currencies?: string[];
  enabled_capabilities?: string[];
  enabled_payment_methods?: Record<string, { enabled?: boolean }> | null;
  parent_organization_id?: string | null;
  responsibilities?: { fees?: { collector?: 'bachs' | 'platform' } };
};

export type BachsCheckout = {
  checkout_id: string;
  checkout_url: string;
  status: string;
  expires_at?: string;
  amount?: string;
  currency?: string;
  payment_status?: string;
  payment_method?: string | null;
  charge?: { id?: string; payment_id?: string; amount?: string; currency?: string; status?: string; payment_method?: string };
  customer_details?: { name?: string; email?: string };
  payment_method_details?: { type?: string; bank_transfer?: { sender_name?: string | null; sender_bank?: string | null } };
};

export type BachsBalance = {
  account_id: string;
  balances: { currency: string; available_balance: string; pending_balance: string; locked_balance?: string; reserve_balance?: string }[];
};

function baseUrl() {
  const key = env('BACHS_API_KEY');
  if (key.startsWith('sk_sandbox_')) return 'https://sandbox-api.bachs.io';
  if (key.startsWith('sk_live_')) return 'https://api.bachs.io';
  throw new Error('BACHS_API_KEY must start with sk_sandbox_ or sk_live_.');
}

export function bachsEnvironment() {
  return env('BACHS_API_KEY').startsWith('sk_sandbox_') ? 'sandbox' : 'production';
}

export async function bachsRequest<T>(path: string, init: RequestInit = {}, accountId?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${env('BACHS_API_KEY')}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (accountId) headers.set('X-Account-Id', accountId);
  const response = await fetch(`${baseUrl()}${path}`, { ...init, headers, cache: 'no-store' });
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) {
    const error = payload?.message ?? payload?.error ?? payload?.detail ?? `Bachs request failed (${response.status})`;
    const message = typeof error === 'string' ? error : JSON.stringify(error);
    throw new Error(message);
  }
  return payload as unknown as T;
}

export async function createConnectedAccount(input: { email: string; businessName: string; entityType: 'individual' | 'company'; idempotencyKey: string; cardEnabled: boolean }) {
  return bachsRequest<BachsAccount>('/v1/accounts', {
    method: 'POST',
    headers: { 'Idempotency-Key': `confirmed-account-${input.idempotencyKey}` },
    body: JSON.stringify({
      contact_email: input.email,
      display_name: input.businessName,
      country: 'NG',
      entity_type: input.entityType,
      configuration: {
        recipient: { capabilities: { transfers: { requested: true }, payouts: { requested: true } } },
      },
      responsibilities: { fees: { collector: 'bachs' } },
      dashboard: 'light',
      dashboard_features: { payout_schedule: true, change_payout_destination: true },
    }),
  });
}

export async function createAccountOnboardingLink(accountId: string, appUrl: string, type: 'onboarding' | 'liveness' | 'update' = 'onboarding') {
  return bachsRequest<{ id: string; url: string; expires_at: string }>(`/v1/accounts/${encodeURIComponent(accountId)}/account-links`, {
    method: 'POST',
    body: JSON.stringify({
      type,
      refresh_url: `${appUrl}/onboarding/bachs/refresh`,
      return_url: `${appUrl}/onboarding/bachs/complete`,
    }),
  });
}

export async function getConnectedAccount(accountId: string) {
  return bachsRequest<BachsAccount>(`/v1/accounts/${encodeURIComponent(accountId)}`);
}

export async function getMyAccount() {
  return bachsRequest<BachsAccount>('/v1/accounts/me');
}

export async function ensurePlatformReady() {
  const account = await getMyAccount();
  if (!account.enabled_capabilities?.includes('connect')) {
    throw new Error('Bachs Connect is not active on your platform account yet. Ask Bachs to enable the Connect capability before onboarding merchants.');
  }
  if (account.enabled_payment_methods?.NGN_BANK_TRANSFER?.enabled !== true) {
    throw new Error('NGN bank transfer is disabled on your Bachs platform account. Enable NGN_BANK_TRANSFER in Bachs checkout settings.');
  }
  if (!account.balance_currencies?.includes('NGN')) {
    await bachsRequest<BachsAccount>(`/v1/accounts/${encodeURIComponent(account.id)}`, {
      method: 'POST',
      body: JSON.stringify({ balance_currencies: { NGN: true } }),
    });
  }
  return { account, cardEnabled: account.enabled_payment_methods?.NGN_CARD?.enabled === true };
}

export async function setAccountFeePreference(accountId: string) {
  return bachsRequest<BachsAccount>(`/v1/accounts/${encodeURIComponent(accountId)}`, {
    method: 'POST',
    body: JSON.stringify({ fee_preference: 'org_pays', balance_currencies: { NGN: true } }),
  }, accountId);
}

export type BachsPayment = {
  payment_id?: string;
  status?: string;
  amount?: string;
  amount_paid?: string;
  currency?: string;
  fees?: { amount?: string; currency?: string } | null;
  fee_paid_by?: 'merchant' | 'platform' | null;
  merchant_bears_cost?: boolean | null;
  payment_method?: string | null;
  customer?: { name?: string | null; email?: string | null } | null;
  payment_method_details?: { type?: string; bank_transfer?: { sender_name?: string | null; sender_bank?: string | null }; card?: { brand?: string; last4?: string } } | null;
  completed_at?: string | null;
};

export async function getPayment(paymentId: string) {
  return bachsRequest<BachsPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`);
}

export async function createAccountLoginLink(accountId: string) {
  return bachsRequest<{ url: string; expires_at: string }>(`/v1/accounts/${encodeURIComponent(accountId)}/login_links`, { method: 'POST' });
}

export async function getConnectedAccountCapabilities(accountId: string) {
  return bachsRequest<{ items: { name: string; status: string; requested?: boolean; status_details?: unknown }[] }>(`/v1/accounts/${encodeURIComponent(accountId)}/capabilities`);
}

export function toMajor(kobo: number) {
  return (kobo / 100).toFixed(2);
}

export function fromMajor(value: unknown) {
  const raw = String(value ?? '0');
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return 0;
  const [whole, fraction = ''] = raw.split('.');
  return Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
}

export async function createBankTransferCheckout(input: {
  accountId: string;
  chargeModel?: 'direct' | 'destination';
  saleId: string;
  reference: string;
  amountKobo: number;
  platformFeeKobo: number;
  successUrl: string;
  cancelUrl: string;
  expiresInMinutes: number;
  metadata: Record<string, unknown>;
  paymentMethodTypes?: string[];
}) {
  const body: Record<string, unknown> = {
    pricing: { currency: 'NGN', name: 'Confirmed sale', amount: toMajor(input.amountKobo) },
    payment_method_types: input.paymentMethodTypes ?? ['NGN_BANK_TRANSFER'],
    customer_bears_fee: false,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    reference: input.reference,
    expires_in_minutes: input.expiresInMinutes,
    metadata: input.metadata,
  };
  if (input.platformFeeKobo > 0) body.platform_fee = toMajor(input.platformFeeKobo);
  if (input.chargeModel === 'destination') body.transfer_data = { destination: input.accountId };
  return bachsRequest<BachsCheckout>('/v1/checkout-sessions', {
    method: 'POST',
    headers: { 'Idempotency-Key': `confirmed-checkout-${input.saleId}` },
    body: JSON.stringify(body),
  }, input.chargeModel === 'destination' ? undefined : input.accountId);
}

export async function getCheckoutSession(checkoutId: string) {
  return bachsRequest<BachsCheckout>(`/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`);
}

export async function getConnectedBalance(accountId: string) {
  return bachsRequest<BachsBalance>('/v1/balances', {}, accountId);
}

export async function getPayoutSchedule(accountId: string) {
  return bachsRequest<{ schedule_by_currency?: Record<string, { interval?: string; next_run_at?: string | null; last_run_at?: string | null; disabled_reason?: string | null }> }>('/v1/balance_settings', {}, accountId);
}

export async function setPayoutSchedule(accountId: string, interval: 'instant' | 'daily' | 'manual') {
  return bachsRequest<{ schedule_by_currency?: Record<string, { interval?: string }> }>('/v1/balance_settings', {
    method: 'POST',
    body: JSON.stringify({ schedule_by_currency: { NGN: { interval } } }),
  }, accountId);
}

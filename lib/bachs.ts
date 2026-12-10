import crypto from 'node:crypto';
import { env } from '@/lib/env';

/**
 * Bachs API client (Bachs Connect, direct charges).
 * Every shop is a Bachs connected account. Sales are checkout sessions created *as that account*
 * (X-Account-Id), so the money lands in the shop's own Bachs balance and pays out to the shop's own bank.
 * Confirmed only takes `platform_fee`. Docs: https://docs.bachs.io
 *
 * Amounts in the Bachs API are decimal strings in naira ("5000.00"), not kobo.
 */

const LIVE = 'https://api.bachs.io';
const SANDBOX = 'https://sandbox-api.bachs.io';

/** Secret key: BACHS_SECRET_KEY or BACHS_API_KEY (either name works). */
export const bachsKey = () => process.env.BACHS_SECRET_KEY || env('BACHS_API_KEY');

export function isBachsLive() {
  const e = (process.env.BACHS_ENVIRONMENT ?? '').toLowerCase();
  if (e) return e === 'live' || e === 'production' || e === 'prod';
  return bachsKey().startsWith('sk_live');
}

export function bachsBase() {
  if (process.env.BACHS_API_BASE) return process.env.BACHS_API_BASE.replace(/\/+$/, '');
  return isBachsLive() ? LIVE : SANDBOX;
}

export class BachsError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, body: unknown, path: string) {
    const b = (body ?? {}) as { detail?: unknown; error_code?: string; message?: string };
    const detail = typeof b.detail === 'string' ? b.detail : b.message || (typeof body === 'string' ? body : '');
    super(`Bachs ${status}${b.error_code ? ` ${b.error_code}` : ''} on ${path}${detail ? `: ${detail}` : ''}`);
    this.status = status;
    this.code = b.error_code ?? null;
  }
}

type Opts = { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; accountId?: string | null; idempotencyKey?: string; query?: Record<string, string> };

export async function bachs<T = any>(path: string, o: Opts = {}): Promise<T> {
  const method = o.method ?? (o.body === undefined ? 'GET' : 'POST');
  const url = new URL(bachsBase() + path);
  for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${bachsKey()}`,
    Accept: 'application/json',
  };
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['Idempotency-Key'] = o.idempotencyKey ?? crypto.randomUUID();
  if (o.accountId) headers['X-Account-Id'] = o.accountId;

  const res = await fetch(url, {
    method,
    headers,
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  if (!res.ok) throw new BachsError(res.status, parsed, path);
  return parsed as T;
}

// ---------- money helpers ----------
export const toNaira = (kobo: number) => (kobo / 100).toFixed(2);
export function toKobo(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
function list(x: any): any[] {
  if (Array.isArray(x)) return x;
  return x?.items ?? x?.data ?? x?.results ?? [];
}

// ---------- connected accounts ----------
export type BachsAccount = {
  id: string;
  capabilities?: Record<string, { status?: string; requested?: boolean } | undefined>;
  requirements?: { currently_due?: string[]; past_due?: string[]; pending_verification?: string[] };
  outstanding?: unknown[];
};

export async function createConnectedAccount(o: { email: string; name: string; entityType: 'individual' | 'company' }) {
  const body: Record<string, unknown> = {
    contact_email: o.email,
    display_name: o.name,
    country: 'NG',
    entity_type: o.entityType,
    capabilities: {
      ngn_bank_transfer_payments: { requested: true },
      ngn_card_payments: { requested: true },
      payouts: { requested: true },
      platform_transfers: { requested: true },
    },
  };
  const dash = process.env.BACHS_SELLER_DASHBOARD ?? 'express';
  if (dash && dash !== 'none') body.dashboard = dash;
  return bachs<BachsAccount>('/v1/accounts', { body });
}

export const getConnectedAccount = (id: string) => bachs<BachsAccount>(`/v1/accounts/${encodeURIComponent(id)}`);

/** The shop pays Bachs's fee out of the sale (never added on top for the customer). Best effort. */
export async function sellerPaysFee(id: string) {
  await bachs(`/v1/accounts/${encodeURIComponent(id)}`, { body: { fee_preference: 'org_pays' } }).catch(() => null);
}

export async function onboardingLink(id: string, appUrl: string) {
  const r = await bachs<{ url: string; expires_at: string }>(`/v1/accounts/${encodeURIComponent(id)}/account-links`, {
    body: { type: 'onboarding', refresh_url: `${appUrl}/api/bachs/onboarding-link`, return_url: `${appUrl}/api/bachs/refresh` },
  });
  return r.url;
}

export type AccountState = { ready: boolean; status: 'active' | 'needs_info' | 'checking' | 'rejected' };

/** Ready = Bachs has switched on NGN bank-transfer collection for this shop. */
export function accountState(a: BachsAccount): AccountState {
  const caps = a.capabilities ?? {};
  const statuses = Object.values(caps).map((c) => c?.status);
  if (statuses.includes('rejected')) return { ready: false, status: 'rejected' };
  const transfer = caps.ngn_bank_transfer_payments?.status ?? caps.bank_transfer?.status;
  if (transfer === 'active') return { ready: true, status: 'active' };
  const due = [...(a.requirements?.currently_due ?? []), ...(a.requirements?.past_due ?? [])];
  return { ready: false, status: due.length ? 'needs_info' : 'checking' };
}

export type PayoutDestination = { id: string; account_name: string | null; bank_name: string | null; account_number: string | null; is_default: boolean };

export async function payoutDestinations(accountId: string): Promise<PayoutDestination[]> {
  const r = await bachs('/v1/payouts/destinations', { accountId });
  return list(r)
    .filter((d: any) => !d.currency || d.currency === 'NGN')
    .map((d: any) => ({
      id: d.id ?? d.destination_id,
      account_name: d.account_name ?? d.name ?? null,
      bank_name: d.bank_name ?? null,
      account_number: d.account_number ?? d.account_number_last4 ?? null,
      is_default: !!d.is_default,
    }));
}

// ---------- sales ----------
export type CheckoutResult = { checkout_id: string; checkout_url: string; expires_at?: string };

export async function createSaleCheckout(o: {
  accountId: string;
  amountKobo: number;
  platformFeeKobo: number;
  reference: string;
  saleId: string;
  email: string;
  minutes: number;
  successUrl: string;
  metadata: Record<string, string>;
}) {
  const types = (process.env.BACHS_PAYMENT_TYPES ?? 'NGN_BANK_TRANSFER,NGN_CARD')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const body: Record<string, unknown> = {
    pricing: { currency: 'NGN', amount: toNaira(o.amountKobo), price_type: 'fixed' },
    billing_currency: 'NGN',
    payment_method_types: types,
    reference: o.reference,
    metadata: { sale_id: o.saleId, ...o.metadata },
    expires_in_minutes: Math.min(1440, Math.max(1, o.minutes)),
    customer: { email: o.email },
    success_url: o.successUrl,
    cancel_url: o.successUrl,
  };
  if (o.platformFeeKobo > 0 && o.platformFeeKobo < o.amountKobo) body.platform_fee = toNaira(o.platformFeeKobo);
  return bachs<CheckoutResult>('/v1/checkout-sessions', { body, accountId: o.accountId, idempotencyKey: `co-${o.reference}` });
}

export type TransferInstructions = {
  charge_id: string | null;
  account_number: string;
  account_name: string | null;
  bank_name: string | null;
  amount_expected_kobo: number | null;
  expires_at: string | null;
};

/**
 * Asks the checkout for its one-time bank-transfer account, the same way Bachs's own hosted page does,
 * so the number can show on the cashier's phone and counter screen.
 * NOTE: these token-scoped `/v1/public/checkouts/...` calls are not in Bachs's published docs. If they
 * fail, the sale still works: the customer scans the QR and pays on Bachs's hosted checkout instead.
 */
export async function transferInstructions(checkoutUrl: string): Promise<TransferInstructions | null> {
  if (process.env.BACHS_SHOW_ACCOUNT_NUMBER === 'false') return null;
  try {
    const token = new URL(checkoutUrl).pathname.replace(/\/+$/, '').split('/').pop();
    if (!token) return null;
    const call = async (path: string, body: unknown) => {
      const res = await fetch(`${bachsBase()}/v1/public/checkouts/${encodeURIComponent(token)}${path}`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new BachsError(res.status, j, path);
      return j as any;
    };
    const quote = await call('/get-quote', { payment_method: 'NGN_BANK_TRANSFER', currency: 'NGN' });
    const quoteId = quote?.quote_id ?? quote?.id;
    if (!quoteId) return null;
    const done = await call('/complete', { payment_method: 'NGN_BANK_TRANSFER', quote_id: quoteId });
    const i = done?.instructions ?? done?.bank_transfer ?? null;
    if (!i?.account_number) return null;
    return {
      charge_id: done.charge_id ?? null,
      account_number: String(i.account_number),
      account_name: i.account_name ?? null,
      bank_name: i.bank_name ?? null,
      amount_expected_kobo: toKobo(i.amount_expected ?? done.amount ?? quote.total_amount),
      expires_at: i.expires_at ?? done.expires_at ?? null,
    };
  } catch (e) {
    console.warn('[bachs] transfer instructions unavailable:', (e as Error).message);
    return null;
  }
}

export const getCheckout = (accountId: string, id: string) =>
  bachs<any>(`/v1/checkout-sessions/${encodeURIComponent(id)}`, { accountId });

export const getPayment = (accountId: string, id: string) => bachs<any>(`/v1/payments/${encodeURIComponent(id)}`, { accountId });

/** Charge id a checkout produced, whatever the field is called. */
export function chargeIdOf(co: any): string | null {
  return co?.charge?.id ?? co?.charge_id ?? co?.payment_id ?? co?.payment?.payment_id ?? co?.payment?.id ?? null;
}

// ---------- balance & payouts ----------
export type Balance = { availableKobo: number; pendingKobo: number };

export async function balance(accountId: string): Promise<Balance> {
  const r = await bachs<any>('/v1/balances', { accountId });
  const rows = Array.isArray(r) ? r : list(r).length ? list(r) : r?.balances ?? [r];
  const ngn = (Array.isArray(rows) ? rows : []).find((b: any) => (b?.currency ?? 'NGN') === 'NGN') ?? {};
  return {
    availableKobo: toKobo(ngn.available_balance ?? ngn.available ?? ngn.available_amount) ?? 0,
    pendingKobo: toKobo(ngn.pending_balance ?? ngn.pending ?? ngn.pending_amount) ?? 0,
  };
}

export type Payout = { id: string; amountKobo: number; feeKobo: number; status: string; created_at: string | null; reference: string | null };

export async function listPayouts(accountId: string): Promise<Payout[]> {
  const r = await bachs('/v1/payouts', { accountId, query: { limit: '20' } });
  return list(r).map((p: any) => ({
    id: p.id ?? p.payout_id,
    amountKobo: toKobo(p.amount) ?? 0,
    feeKobo: toKobo(p.fee ?? p.fees?.amount) ?? 0,
    status: String(p.status ?? 'pending').toLowerCase(),
    created_at: p.created_at ?? null,
    reference: p.reference ?? null,
  }));
}

/** Pays the shop's whole available NGN balance to its default bank account, leaving room for the payout fee. */
export async function payoutAvailable(accountId: string, reference: string) {
  const fee = Math.round(Number(process.env.BACHS_PAYOUT_FEE_NAIRA ?? '100') * 100);
  const min = Math.round(Number(process.env.BACHS_PAYOUT_MIN_NAIRA ?? '1000') * 100);
  const { availableKobo } = await balance(accountId);
  const amount = availableKobo - fee;
  if (amount < min) return { skipped: true as const, availableKobo };
  const dests = await payoutDestinations(accountId);
  const dest = dests.find((d) => d.is_default) ?? dests[0];
  if (!dest) throw new Error('No payout bank account on this shop yet. Finish verification first.');
  const p = await bachs<any>('/v1/payouts', {
    body: { destination: dest.id, amount: toNaira(amount), reference },
    accountId,
    idempotencyKey: `po-${reference}`,
  });
  return { skipped: false as const, amountKobo: amount, id: p?.id ?? p?.payout_id ?? null, status: p?.status ?? 'pending' };
}

// ---------- webhooks ----------
/** X-Bachs-Signature-V2 (t=…,v1=…) or the older X-Bachs-Timestamp + X-Bachs-Signature pair. HMAC-SHA256 of `${t}.${raw}`. */
export function validBachsSignature(raw: string, h: Headers, secret: string): boolean {
  let ts: string | null = null;
  const sigs: string[] = [];
  const v2 = h.get('x-bachs-signature-v2');
  if (v2) {
    for (const part of v2.split(',')) {
      const [k, ...rest] = part.trim().split('=');
      const v = rest.join('=');
      if (k === 't') ts = v;
      if (k === 'v1' && v) sigs.push(v);
    }
  } else {
    ts = h.get('x-bachs-timestamp');
    const s = h.get('x-bachs-signature');
    if (s) sigs.push(s);
  }
  if (!ts || !sigs.length) return false;

  const tsSeconds = /^\d+$/.test(ts) ? Number(ts) / (ts.length > 11 ? 1000 : 1) : Date.parse(ts) / 1000;
  if (!Number.isFinite(tsSeconds) || Math.abs(Date.now() / 1000 - tsSeconds) > 300) return false;

  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex'));
  return sigs.some((s) => {
    const b = Buffer.from(s);
    return b.length === expected.length && crypto.timingSafeEqual(b, expected);
  });
}

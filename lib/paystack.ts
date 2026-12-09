import { env } from '@/lib/env';

const BASE = 'https://api.paystack.co';

type PaystackResponse<T> = { status: boolean; message: string; data: T; meta?: { next?: string | null } };

async function ps<T>(path: string, init?: RequestInit): Promise<PaystackResponse<T>> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env('PAYSTACK_SECRET_KEY')}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => null)) as PaystackResponse<T> | null;
  if (!res.ok || !json?.status) {
    throw new Error(json?.message || `Paystack error ${res.status}`);
  }
  return json;
}

export type Bank = { name: string; code: string; active: boolean; type?: string };

export async function listBanks(): Promise<Bank[]> {
  const banks: Bank[] = [];
  let next: string | null | undefined = undefined;
  for (let i = 0; i < 10; i++) {
    const q: string = `/bank?country=nigeria&currency=NGN&use_cursor=true&perPage=100${next ? `&next=${encodeURIComponent(next)}` : ''}`;
    const r: PaystackResponse<Bank[]> = await ps<Bank[]>(q);
    banks.push(...r.data);
    next = r.meta?.next;
    if (!next) break;
  }
  const seen = new Set<string>();
  return banks
    .filter((b) => b.active !== false && !seen.has(b.code) && seen.add(b.code))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolveAccount(accountNumber: string, bankCode: string) {
  const r = await ps<{ account_number: string; account_name: string }>(
    `/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`
  );
  return r.data;
}

export async function createSubaccount(input: {
  business_name: string;
  settlement_bank: string;
  account_number: string;
  percentage_charge: number;
}) {
  const r = await ps<{ subaccount_code: string; settlement_bank: string; account_name?: string }>(
    '/subaccount',
    { method: 'POST', body: JSON.stringify(input) }
  );
  return r.data;
}

export type TransferCharge = {
  reference: string;
  status: string;
  display_text?: string;
  account_name?: string;
  account_number?: string;
  account_expires_at?: string;
  bank?: { name?: string; slug?: string };
};

/** Creates a one-time bank account the buyer transfers into ("Pay with Transfer"). */
export async function chargeBankTransfer(input: {
  email: string;
  amountKobo: number;
  reference: string;
  subaccount: string;
  bearer: 'account' | 'subaccount';
  expiresAt: string;
  transactionChargeKobo?: number; // Confirmed's fee in kobo; overrides the subaccount's percentage
  metadata?: Record<string, unknown>;
}) {
  const r = await ps<TransferCharge>('/charge', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      reference: input.reference,
      subaccount: input.subaccount,
      bearer: input.bearer,
      ...(input.transactionChargeKobo !== undefined ? { transaction_charge: input.transactionChargeKobo } : {}),
      bank_transfer: { account_expires_at: input.expiresAt },
      metadata: input.metadata,
    }),
  });
  return r.data;
}

export type VerifiedTransaction = {
  status: string;
  reference: string;
  amount: number;
  channel?: string;
  paid_at?: string;
  authorization?: {
    sender_name?: string | null;
    sender_bank?: string | null;
    account_name?: string | null;
    bank?: string | null;
  };
};

export async function verifyTransaction(reference: string) {
  const r = await ps<VerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return r.data;
}

// ---------- Settlements (v0.7) ----------

export async function fetchSubaccount(code: string) {
  const r = await ps<{ id: number; subaccount_code: string }>(`/subaccount/${encodeURIComponent(code)}`);
  return r.data;
}

export type PaystackSettlement = {
  id: number;
  status: string; // success | processing | pending | failed
  total_amount?: number;
  effective_amount?: number;
  total_fees?: number;
  settlement_date?: string | null;
  createdAt?: string;
};

export async function listSettlements(o: { subaccount: number | string; from: string; perPage?: number; page?: number }) {
  const q = new URLSearchParams({
    subaccount: String(o.subaccount),
    from: o.from,
    perPage: String(o.perPage ?? 50),
    page: String(o.page ?? 1),
  });
  const r = await ps<PaystackSettlement[]>(`/settlement?${q}`);
  return r.data ?? [];
}

export async function listSettlementTransactions(settlementId: number, page = 1, perPage = 100) {
  const r = await ps<{ reference: string; status: string; amount: number }[]>(
    `/settlement/${settlementId}/transactions?perPage=${perPage}&page=${page}`
  );
  return r.data ?? [];
}

// ---------- Hosted checkout: card, USSD, bank app (v0.9) ----------

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  subaccount: string;
  bearer: 'account' | 'subaccount';
  transactionChargeKobo: number;
  callbackUrl: string;
  channels: string[];
  metadata?: Record<string, unknown>;
}) {
  const r = await ps<{ authorization_url: string; access_code: string; reference: string }>('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      reference: input.reference,
      subaccount: input.subaccount,
      bearer: input.bearer,
      transaction_charge: input.transactionChargeKobo,
      callback_url: input.callbackUrl,
      channels: input.channels,
      metadata: input.metadata,
    }),
  });
  return r.data;
}

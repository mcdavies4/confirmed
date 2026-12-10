import { createAdmin } from '@/lib/supabase/admin';

export const MAX_PARTS = 20;
export const BILL_OPEN_HOURS = 8;

export type Bill = {
  id: string;
  seller_id: string;
  created_by: string | null;
  created_by_name: string | null;
  total_kobo: number;
  note: string | null;
  items: { name: string; qty: number; price_kobo: number }[] | null;
  status: 'open' | 'paid' | 'cancelled';
  created_at: string;
  paid_at: string | null;
};

export type BillPart = {
  id: string;
  amount_kobo: number;
  paid_amount_kobo: number | null;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  expires_at: string | null;
  payer_name: string | null;
  reference: string;
  pay_bank: string | null;
  pay_account_number: string | null;
  pay_account_name: string | null;
  pay_amount_kobo?: number | null;
  checkout_url?: string | null;
  created_at: string;
};

export type BillSummary = {
  bill: Bill;
  parts: BillPart[];
  paidKobo: number;
  pendingKobo: number;
  remainingKobo: number; // total - paid
  openKobo: number; // total - paid - pending (what a new payer can still take)
  stale: boolean; // open too long to accept new payers
};

export function summarise(bill: Bill, parts: BillPart[]): BillSummary {
  const now = Date.now();
  const paidKobo = parts.filter((p) => p.status === 'paid').reduce((t, p) => t + (p.paid_amount_kobo ?? p.amount_kobo), 0);
  const pendingKobo = parts
    .filter((p) => p.status === 'pending' && (!p.expires_at || Date.parse(p.expires_at) > now))
    .reduce((t, p) => t + p.amount_kobo, 0);
  const remainingKobo = Math.max(0, bill.total_kobo - paidKobo);
  return {
    bill,
    parts,
    paidKobo,
    pendingKobo,
    remainingKobo,
    openKobo: Math.max(0, remainingKobo - pendingKobo),
    stale: now - Date.parse(bill.created_at) > BILL_OPEN_HOURS * 3_600_000,
  };
}

const PART_COLS =
  'id, amount_kobo, paid_amount_kobo, status, expires_at, payer_name, reference, pay_bank, pay_account_number, pay_account_name, pay_amount_kobo, checkout_url, created_at';

export async function billSummary(billId: string): Promise<BillSummary | null> {
  const admin = createAdmin();
  const { data: bill } = await admin.from('bills').select('*').eq('id', billId).maybeSingle();
  if (!bill) return null;
  const { data: parts } = await admin.from('sales').select(PART_COLS).eq('bill_id', billId).order('created_at');
  return summarise(bill as Bill, (parts ?? []) as BillPart[]);
}

/** Marks the bill paid once paid parts cover the total. Returns the fresh summary. */
export async function completeBillIfPaid(billId: string) {
  const s = await billSummary(billId);
  if (!s) return null;
  if (s.bill.status === 'open' && s.paidKobo >= s.bill.total_kobo) {
    const paidAt = new Date().toISOString();
    await createAdmin().from('bills').update({ status: 'paid', paid_at: paidAt }).eq('id', billId).eq('status', 'open');
    s.bill.status = 'paid';
    s.bill.paid_at = paidAt;
  }
  return s;
}

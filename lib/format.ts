export function naira(kobo: number) {
  return '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
}

export function spokenAmount(kobo: number) {
  const n = kobo / 100;
  return `${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })} naira`;
}

export function titleCase(s?: string | null) {
  if (!s) return '';
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** First two names only — easier to hear on a noisy shop floor. */
export function shortName(s?: string | null) {
  return titleCase(s).split(' ').slice(0, 2).join(' ');
}

export function newReference() {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `CNF-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function startOfTodayLagos() {
  const offset = 60 * 60 * 1000; // WAT = UTC+1
  const lagos = new Date(Date.now() + offset);
  lagos.setUTCHours(0, 0, 0, 0);
  return new Date(lagos.getTime() - offset);
}

export function timeLagos(iso: string) {
  return new Date(iso).toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  });
}

export type Sale = {
  id: string;
  seller_id: string;
  amount_kobo: number;
  note: string | null;
  reference: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  pay_bank: string | null;
  pay_account_number: string | null;
  pay_account_name: string | null;
  expires_at: string | null;
  paid_amount_kobo: number | null;
  payer_name: string | null;
  payer_bank: string | null;
  paid_at: string | null;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
  settled_at?: string | null;
  provider?: string | null;
  checkout_id?: string | null;
  checkout_url?: string | null;
  charge_id?: string | null;
  /** What the customer must send if it differs from amount_kobo (provider fee passed on). */
  pay_amount_kobo?: number | null;
};

/** Amount the customer must actually transfer. */
export const amountToSend = (s: { amount_kobo: number; pay_amount_kobo?: number | null }) => s.pay_amount_kobo ?? s.amount_kobo;

/** "2026-12-08" for today in Lagos. */
export function todayLagosISODate() {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** UTC range covering one Lagos calendar day. */
export function lagosDayRange(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const d = m ? date : todayLagosISODate();
  const [y, mo, da] = d.split('-').map(Number);
  const start = new Date(Date.UTC(y, mo - 1, da) - 60 * 60 * 1000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { date: d, start: start.toISOString(), end: end.toISOString() };
}

import crypto from 'node:crypto';
import { createAdmin } from '@/lib/supabase/admin';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export const PAIR_MINUTES = 15;

export function newPairCode() {
  const bytes = crypto.randomBytes(6);
  const raw = Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
  return `${raw.slice(0, 3)}-${raw.slice(3)}`;
}

export function normaliseCode(input: string) {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 6 ? `${s.slice(0, 3)}-${s.slice(3)}` : null;
}

export function newToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export type CounterRow = {
  id: string;
  seller_id: string;
  name: string;
  active: boolean;
  current_sale_id: string | null;
  current_bill_id: string | null;
  current_set_at: string | null;
  last_seen: string | null;
};

/** The paired counter device making this request, from the x-counter-token header. */
export async function counterFromRequest(request: Request): Promise<CounterRow | null> {
  const token = request.headers.get('x-counter-token');
  if (!token || token.length < 20) return null;
  const { data } = await createAdmin()
    .from('counters')
    .select('id, seller_id, name, active, current_sale_id, current_bill_id, current_set_at, last_seen')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  return data && data.active ? (data as CounterRow) : null;
}

/** Point a counter screen at a sale or a bill. Silently ignores counters from another business. */
export async function showOnCounter(counterId: unknown, sellerId: string, target: { saleId?: string; billId?: string }) {
  if (typeof counterId !== 'string' || !/^[0-9a-f-]{36}$/i.test(counterId)) return;
  await createAdmin()
    .from('counters')
    .update({
      current_sale_id: target.saleId ?? null,
      current_bill_id: target.billId ?? null,
      current_set_at: new Date().toISOString(),
    })
    .eq('id', counterId)
    .eq('seller_id', sellerId)
    .eq('active', true);
}

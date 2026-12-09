import { createAdmin } from '@/lib/supabase/admin';
import { lagosDayRange } from '@/lib/format';

export type TillTotals = {
  date: string;
  transferKobo: number;
  transferCount: number;
  cashKobo: number;
  cashCount: number;
  posKobo: number;
  posCount: number;
};

/** One person's takings for one Lagos day: confirmed transfers + recorded cash + recorded POS. */
export async function tillTotals(sellerId: string, userId: string, date: string): Promise<TillTotals> {
  const r = lagosDayRange(date);
  const admin = createAdmin();
  const [{ data: sales }, { data: entries }] = await Promise.all([
    admin
      .from('sales')
      .select('amount_kobo, paid_amount_kobo')
      .eq('seller_id', sellerId)
      .eq('created_by', userId)
      .eq('status', 'paid')
      .gte('created_at', r.start)
      .lt('created_at', r.end),
    admin
      .from('till_entries')
      .select('kind, amount_kobo')
      .eq('seller_id', sellerId)
      .eq('created_by', userId)
      .gte('created_at', r.start)
      .lt('created_at', r.end),
  ]);
  const cash = (entries ?? []).filter((e) => e.kind === 'cash');
  const pos = (entries ?? []).filter((e) => e.kind === 'pos');
  return {
    date: r.date,
    transferKobo: (sales ?? []).reduce((t, s) => t + (s.paid_amount_kobo ?? s.amount_kobo), 0),
    transferCount: sales?.length ?? 0,
    cashKobo: cash.reduce((t, e) => t + e.amount_kobo, 0),
    cashCount: cash.length,
    posKobo: pos.reduce((t, e) => t + e.amount_kobo, 0),
    posCount: pos.length,
  };
}

export async function closedToday(sellerId: string, userId: string, date: string) {
  const { data } = await createAdmin()
    .from('closes')
    .select('id')
    .eq('seller_id', sellerId)
    .eq('user_id', userId)
    .eq('business_date', date)
    .maybeSingle();
  return !!data;
}

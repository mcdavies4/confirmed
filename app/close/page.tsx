import Link from 'next/link';
import { requireMember } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { tillTotals } from '@/lib/close';
import { todayLagosISODate } from '@/lib/format';
import CloseTill from '@/components/CloseTill';

export const dynamic = 'force-dynamic';

export default async function ClosePage() {
  const { user, m } = await requireMember();
  const date = todayLagosISODate();
  const totals = await tillTotals(m.sellerId, user.id, date);
  const { data: existing } = await createAdmin()
    .from('closes')
    .select('*')
    .eq('seller_id', m.sellerId)
    .eq('user_id', user.id)
    .eq('business_date', date)
    .maybeSingle();

  return (
    <main className="wrap stack">
      <div className="row">
        <Link href="/dashboard" className="btn ghost small">← Back</Link>
        <span className="small muted">{m.displayName} · {date}</span>
      </div>
      <h2 style={{ margin: 0 }}>Close my till</h2>
      <CloseTill totals={totals} existing={existing} />
    </main>
  );
}

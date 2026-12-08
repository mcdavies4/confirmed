import Link from 'next/link';
import { requireOwner } from '@/lib/membership';
import { lagosDayRange, naira, shortName, timeLagos, todayLagosISODate, type Sale } from '@/lib/format';
import SignOutButton from '@/components/SignOutButton';
import DatePicker from '@/components/DatePicker';

export const dynamic = 'force-dynamic';

type Row = { name: string; paidCount: number; paidKobo: number; pending: number; expired: number; failed: number };

export default async function Reports({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { supabase, m } = await requireOwner();
  const { date, start, end } = lagosDayRange((await searchParams).date ?? '');

  const { data } = await supabase
    .from('sales')
    .select('*')
    .eq('seller_id', m.sellerId)
    .gte('created_at', start)
    .lt('created_at', end)
    .order('created_at', { ascending: false });
  const sales = (data ?? []) as Sale[];

  const byCashier = new Map<string, Row>();
  for (const s of sales) {
    const key = s.created_by_name || 'Owner';
    const r = byCashier.get(key) ?? { name: key, paidCount: 0, paidKobo: 0, pending: 0, expired: 0, failed: 0 };
    if (s.status === 'paid') {
      r.paidCount++;
      r.paidKobo += s.paid_amount_kobo ?? s.amount_kobo;
    } else if (s.status === 'pending') r.pending++;
    else if (s.status === 'expired') r.expired++;
    else r.failed++;
    byCashier.set(key, r);
  }
  const rows = [...byCashier.values()].sort((a, b) => b.paidKobo - a.paidKobo);
  const total = rows.reduce((t, r) => t + r.paidKobo, 0);
  const unpaid = sales.filter((s) => s.status !== 'paid').length;

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <nav className="tabs">
        <Link href="/dashboard" className="tab">Today</Link>
        <Link href="/reports" className="tab active">Reports</Link>
        <Link href="/staff" className="tab">Staff</Link>
      </nav>

      <div className="row">
        <DatePicker value={date} max={todayLagosISODate()} />
        <a className="btn ghost small" href={`/api/reports/csv?date=${date}`}>Download CSV</a>
      </div>

      <div className="card">
        <div className="small muted">Confirmed into your bank</div>
        <div className="total">{naira(total)}</div>
        <div className="small muted">
          {sales.length - unpaid} paid · {unpaid} not paid (expired, failed or still open)
        </div>
      </div>

      <div className="card">
        <div className="small muted" style={{ marginBottom: 8 }}>By cashier</div>
        {rows.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>No sales on this day.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Cashier</th><th>Paid</th><th className="num">Confirmed</th><th>Not paid</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td style={{ fontWeight: 700 }}>{r.name}</td>
                  <td>{r.paidCount}</td>
                  <td className="num">{naira(r.paidKobo)}</td>
                  <td className={r.expired + r.failed + r.pending ? 'warn' : ''}>
                    {r.expired + r.failed + r.pending}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small muted" style={{ margin: '10px 0 0' }}>
          At close, each cashier&rsquo;s <b>Confirmed</b> figure is exactly what they should account for.
          A sale marked &ldquo;not paid&rdquo; where goods left the shop is a loss to ask about.
        </p>
      </div>

      {sales.length > 0 && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 4 }}>All sales</div>
          <div className="list">
            {sales.map((s) => (
              <Link key={s.id} href={`/sale/${s.id}`} className="list-item">
                <div>
                  <div style={{ fontWeight: 700 }}>{naira(s.paid_amount_kobo ?? s.amount_kobo)}</div>
                  <div className="small muted">
                    {timeLagos(s.created_at)} · {s.created_by_name || 'Owner'}
                    {s.payer_name ? ` · from ${shortName(s.payer_name)}` : ''}
                    {s.note ? ` · ${s.note}` : ''}
                  </div>
                </div>
                <span className={`tag ${s.status}`}>{s.status}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

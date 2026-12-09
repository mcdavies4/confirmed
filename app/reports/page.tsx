import Link from 'next/link';
import { requireOwner } from '@/lib/membership';
import { lagosDayRange, naira, shortName, timeLagos, todayLagosISODate, type Sale } from '@/lib/format';
import SignOutButton from '@/components/SignOutButton';
import DatePicker from '@/components/DatePicker';
import OwnerTabs from '@/components/OwnerTabs';
import ReopenClose from '@/components/ReopenClose';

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

  // Items sold: from paid single sales, plus fully paid split bills
  type Snap = { name: string; qty: number; price_kobo: number };
  const itemTotals = new Map<string, { qty: number; kobo: number }>();
  const addSnaps = (snaps: Snap[] | null | undefined) => {
    for (const it of snaps ?? []) {
      const t = itemTotals.get(it.name) ?? { qty: 0, kobo: 0 };
      t.qty += it.qty;
      t.kobo += it.qty * it.price_kobo;
      itemTotals.set(it.name, t);
    }
  };
  sales.filter((s) => s.status === 'paid').forEach((s) => addSnaps((s as unknown as { items: Snap[] | null }).items));
  const { data: paidBills } = await supabase
    .from('bills')
    .select('items')
    .eq('seller_id', m.sellerId)
    .eq('status', 'paid')
    .gte('created_at', start)
    .lt('created_at', end);
  (paidBills ?? []).forEach((b) => addSnaps(b.items as Snap[] | null));
  const { data: tillData } = await supabase
    .from('till_entries')
    .select('kind, amount_kobo, created_by_name, items')
    .eq('seller_id', m.sellerId)
    .gte('created_at', start)
    .lt('created_at', end);
  const till = tillData ?? [];
  till.forEach((e) => addSnaps(e.items as Snap[] | null));
  const cashTotal = till.filter((e) => e.kind === 'cash').reduce((t, e) => t + e.amount_kobo, 0);
  const posTotal = till.filter((e) => e.kind === 'pos').reduce((t, e) => t + e.amount_kobo, 0);
  const { data: closes } = await supabase
    .from('closes')
    .select('id, staff_name, transfer_kobo, cash_kobo, pos_kobo, float_kobo, expected_cash_kobo, counted_cash_kobo, difference_kobo, note, created_at')
    .eq('seller_id', m.sellerId)
    .eq('business_date', date)
    .order('created_at');

  const topItems = [...itemTotals.entries()].sort((a, b) => b[1].kobo - a[1].kobo).slice(0, 15);
  const total = rows.reduce((t, r) => t + r.paidKobo, 0);
  const unpaid = sales.filter((s) => s.status !== 'paid').length;

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/reports" />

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
        <div className="small" style={{ marginTop: 6 }}>
          + Cash <b>{naira(cashTotal)}</b> · POS <b>{naira(posTotal)}</b> · All takings <b>{naira(total + cashTotal + posTotal)}</b>
        </div>
      </div>

      <div className="card">
        <div className="small muted" style={{ marginBottom: 8 }}>Till close</div>
        {(closes ?? []).length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>Nobody has closed their till for this day yet.</p>
        ) : (
          <div className="list">
            {(closes ?? []).map((c) => (
              <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <div className="small" style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{c.staff_name || 'Owner'}</div>
                  <div className="muted">
                    Transfers {naira(c.transfer_kobo)} · POS {naira(c.pos_kobo)} · Cash {naira(c.cash_kobo)}
                  </div>
                  <div className="muted">
                    Drawer: expected {naira(c.expected_cash_kobo)} (float {naira(c.float_kobo)}) · counted {naira(c.counted_cash_kobo)}
                  </div>
                  {c.note && <div className="muted">“{c.note}”</div>}
                </div>
                <div className="stack" style={{ gap: 6, alignItems: 'flex-end', flexShrink: 0 }}>
                  <span className={`tag ${c.difference_kobo === 0 ? 'paid' : c.difference_kobo < 0 ? 'failed' : 'pending'}`}>
                    {c.difference_kobo === 0 ? 'balanced' : c.difference_kobo < 0 ? `${naira(-c.difference_kobo)} short` : `${naira(c.difference_kobo)} over`}
                  </span>
                  <ReopenClose id={c.id} name={c.staff_name || 'Owner'} />
                </div>
              </div>
            ))}
          </div>
        )}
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

      {topItems.length > 0 && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 8 }}>Items sold (paid only)</div>
          <table className="table">
            <thead><tr><th>Item</th><th>Qty</th><th className="num">Revenue</th></tr></thead>
            <tbody>
              {topItems.map(([name, t]) => (
                <tr key={name}><td style={{ fontWeight: 700 }}>{name}</td><td>{t.qty}</td><td className="num">{naira(t.kobo)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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

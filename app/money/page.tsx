import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { syncSettlements } from '@/lib/settlements';
import { breakdown, pricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import SyncSettlementsButton from '@/components/SyncSettlementsButton';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function when(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-NG', {
    timeZone: 'Africa/Lagos',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function MoneyPage() {
  const { m } = await requireOwner();
  const sync = await syncSettlements(m.sellerId); // throttled; cheap on repeat visits
  const admin = createAdmin();

  const [{ data: seller }, { data: settlements }, { data: unsettled }] = await Promise.all([
    admin.from('sellers').select('bank_name, account_number, account_name, settlements_synced_at').eq('id', m.sellerId).maybeSingle(),
    admin
      .from('settlements')
      .select('id, status, effective_amount_kobo, total_amount_kobo, total_fees_kobo, settlement_date, sales_count')
      .eq('seller_id', m.sellerId)
      .order('settlement_date', { ascending: false, nullsFirst: true })
      .limit(30),
    admin
      .from('sales')
      .select('amount_kobo, paid_amount_kobo, paid_at')
      .eq('seller_id', m.sellerId)
      .eq('status', 'paid')
      .is('settlement_id', null)
      .gte('paid_at', new Date(Date.now() - 21 * 86_400_000).toISOString()),
  ]);

  const cfg = pricingConfig();
  const onTheWay = (unsettled ?? []).reduce((t, s) => t + breakdown(s.paid_amount_kobo ?? s.amount_kobo, cfg).sellerKobo, 0);
  const paidOut = (settlements ?? []).filter((s) => s.status === 'success').reduce((t, s) => t + (s.effective_amount_kobo ?? 0), 0);

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/money" />

      <div className="card stack" style={{ gap: 6 }}>
        <div className="small muted">On its way to your bank</div>
        <div className="total">{naira(onTheWay)}</div>
        <div className="small muted">
          {(unsettled ?? []).length} confirmed transfer{(unsettled ?? []).length === 1 ? '' : 's'} not yet paid out by Paystack ·
          estimate after fees
        </div>
      </div>

      <div className="card stack" style={{ gap: 6 }}>
        <div className="small muted">Paid into your bank (last 21 days)</div>
        <div className="total" style={{ color: 'var(--green)' }}>{naira(paidOut)}</div>
        <div className="small muted">
          {seller?.account_name} · {seller?.bank_name} ••{seller?.account_number?.slice(-4)}
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="small muted">Payouts from Paystack</span>
          <SyncSettlementsButton />
        </div>
        {!sync.ok && <div className="error" style={{ marginBottom: 8 }}>Couldn&rsquo;t reach Paystack: {sync.error}</div>}
        {(settlements ?? []).length === 0 ? (
          <p className="small muted" style={{ margin: '8px 0' }}>
            No payouts yet. Paystack pays confirmed transfers into your bank on its settlement schedule.
          </p>
        ) : (
          <div className="list">
            {(settlements ?? []).map((s) => (
              <div key={s.id} className="list-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{naira(s.effective_amount_kobo ?? s.total_amount_kobo ?? 0)}</div>
                  <div className="small muted">
                    {when(s.settlement_date)}
                    {s.sales_count ? ` · ${s.sales_count} sale${s.sales_count === 1 ? '' : 's'}` : ''}
                  </div>
                </div>
                <span className={`tag ${s.status === 'success' ? 'paid' : s.status === 'failed' ? 'failed' : 'pending'}`}>
                  {s.status === 'success' ? 'in bank' : s.status}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="small muted" style={{ margin: '10px 0 0' }}>
          Last checked {when(seller?.settlements_synced_at ?? null)}. Figures come straight from Paystack. Cash and POS
          aren&rsquo;t included — they don&rsquo;t go through Paystack.
        </p>
      </div>
    </main>
  );
}

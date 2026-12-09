import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { getConnectedBalance, getPayoutSchedule } from '@/lib/bachs';
import { fromMajor } from '@/lib/bachs';
import { naira } from '@/lib/format';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import PayoutScheduleControl from '@/components/PayoutScheduleControl';
import BachsDashboardButton from '@/components/BachsDashboardButton';

export const dynamic = 'force-dynamic';

function when(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default async function MoneyPage() {
  const { m } = await requireOwner();
  const admin = createAdmin();
  const [{ data: seller }, { data: payouts }] = await Promise.all([
    admin.from('sellers').select('bachs_account_id, bachs_payouts_status').eq('id', m.sellerId).maybeSingle(),
    admin.from('bachs_payouts').select('id, status, amount_kobo, fee_kobo, total_debited_kobo, currency, reference, failure_reason, created_at, paid_at').eq('seller_id', m.sellerId).order('created_at', { ascending: false }).limit(20),
  ]);

  let available = 0;
  let pending = 0;
  let interval = 'manual';
  let issue = '';
  if (seller?.bachs_account_id) {
    try {
      const balance = await getConnectedBalance(seller.bachs_account_id);
      const ngn = balance.balances?.find((b) => b.currency === 'NGN');
      available = fromMajor(ngn?.available_balance);
      pending = fromMajor(ngn?.pending_balance);
    } catch (e) { issue = `Balance: ${(e as Error).message}`; }
    try {
      const schedule = await getPayoutSchedule(seller.bachs_account_id);
      interval = schedule.schedule_by_currency?.NGN?.interval ?? 'manual';
    } catch (e) { issue = [issue, `Payout schedule: ${(e as Error).message}`].filter(Boolean).join(' · '); }
  }

  return (
    <main className="wrap stack">
      <div className="row"><div className="brand"><span className="dot" /> {m.businessName}</div><SignOutButton /></div>
      <OwnerTabs active="/money" />
      {!seller?.bachs_account_id ? (
        <div className="card stack"><b>Bachs is not connected</b><p className="small muted">Connect your Bachs merchant account in Settings before accepting or viewing Bachs payments.</p><a className="btn" href="/settings">Open Settings</a></div>
      ) : (
        <>
          {issue && <div className="error">Bachs account information: {issue}</div>}
          <div className="card stack" style={{ gap: 6 }}>
            <div className="small muted">Available to withdraw · NGN</div>
            <div className="total">{naira(available)}</div>
            <div className="small muted">Pending settlement: {naira(pending)}</div>
          </div>
          <div className="card stack">
            <b>Automatic payouts</b>
            {seller.bachs_payouts_status !== 'active' && <div className="error">Bachs payouts are not active yet. Finish merchant verification in Settings.</div>}
            <PayoutScheduleControl initialInterval={interval} enabled={seller.bachs_payouts_status === 'active'} />
            <BachsDashboardButton />
          </div>
          <div className="card">
            <b>Payout history</b>
            {(payouts ?? []).length === 0 ? <p className="small muted">No Bachs payouts recorded yet. Payout updates will appear here.</p> : (
              <div className="list">{(payouts ?? []).map((p) => (
                <div className="list-item" key={p.id}>
                  <div><div style={{ fontWeight: 800 }}>{naira(p.amount_kobo ?? 0)}</div><div className="small muted">{when(p.paid_at ?? p.created_at)}{p.reference ? ` · ${p.reference}` : ''}</div>{p.failure_reason && <div className="small error">{p.failure_reason}</div>}</div>
                  <span className={`tag ${p.status === 'paid' ? 'paid' : p.status === 'failed' ? 'failed' : 'pending'}`}>{p.status}</span>
                </div>
              ))}</div>
            )}
          </div>
        </>
      )}
      <p className="small muted">Balances and payout status come from Bachs. Confirmed does not receive or hold merchant collections. Bachs starts instant payouts after eligible funds settle. The first payout may be reviewed, and bank delivery is asynchronous.</p>
    </main>
  );
}

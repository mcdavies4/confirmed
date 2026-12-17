import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { syncSettlements } from '@/lib/settlements';
import { breakdown, pricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import SyncSettlementsButton from '@/components/SyncSettlementsButton';
import WithdrawButton from '@/components/WithdrawButton';
import PayoutBankForm from '@/components/PayoutBankForm';
import { balance, listPayouts, payoutDestinations, pickDestination, konfamTransfers, type Balance, type Payout, type PayoutDestination, type KonfamTransfer } from '@/lib/bachs';
import { refreshBachsSeller } from '@/lib/bachsSeller';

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
  const { data: shop } = await createAdmin().from('sellers').select('provider, bachs_account_id').eq('id', m.sellerId).maybeSingle();
  if (shop?.provider === 'bachs') return <BachsMoney sellerId={m.sellerId} businessName={m.businessName} accountId={shop.bachs_account_id} />;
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

  const cfg = pricingConfig('paystack');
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

async function BachsMoney({ sellerId, businessName, accountId }: { sellerId: string; businessName: string; accountId: string | null }) {
  let bal: Balance | null = null;
  let payouts: Payout[] = [];
  let dest: PayoutDestination | null = null;
  let moves: KonfamTransfer[] = [];
  let error = '';
  if (accountId) {
    await refreshBachsSeller({ sellerId }).catch(() => null); // keeps the "settles to" bank current
    try {
      const [b, p, d, tr] = await Promise.all([
        balance(accountId),
        listPayouts(accountId).catch(() => []),
        payoutDestinations(accountId).catch(() => []),
        konfamTransfers(accountId).catch(() => []),
      ]);
      bal = b;
      payouts = p;
      dest = pickDestination(d);
      moves = tr;
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('bank_name, account_number, account_name, bachs_ready, payout_mode')
    .eq('id', sellerId)
    .maybeSingle();

  // One plain sentence: why Withdraw is off, or when the money will arrive.
  const nightly = (seller?.payout_mode ?? 'nightly') !== 'manual';
  const available = bal?.availableKobo ?? 0;
  const pending = bal?.pendingKobo ?? 0;
  let payoutNote: { tone: 'wait' | 'ok'; text: string };
  if (!seller?.bachs_ready) {
    payoutNote = { tone: 'wait', text: 'Finish verifying your business first (Dashboard › setup checklist). Then you can withdraw here.' };
  } else if (!dest) {
    payoutNote = { tone: 'wait', text: 'Add your payout bank above so we know where to send your money.' };
  } else if (!dest.usable) {
    payoutNote = { tone: 'wait', text: `Bachs is checking your ${dest.bank_name ?? 'bank'} account. This happens once for a new bank. Your sales keep working, and the money waits safely until it's approved.` };
  } else if (available <= 0 && pending > 0) {
    payoutNote = { tone: 'wait', text: `${naira(pending)} is still settling. It moves to "Ready to send" once Bachs clears it${nightly ? ', then goes to your bank in the nightly payout' : ''}.` };
  } else if (available <= 0) {
    payoutNote = { tone: 'ok', text: nightly ? 'Nothing to send yet. Money from new sales goes to your bank every night at 10pm.' : 'Nothing to send yet.' };
  } else {
    payoutNote = { tone: 'ok', text: nightly ? 'Tap Withdraw to get it now, or leave it — we send it to your bank tonight at 10pm.' : 'Auto payout is off. Tap Withdraw when you want it (turn nightly payouts on in Settings).' };
  }

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/money" />

      {error && <div className="error">Couldn&rsquo;t reach Bachs: {error}</div>}

      <section className="bal-card" aria-label="Your balance">
        <div className="bal-label">Ready to send to your bank</div>
        <div className="bal-amount">{naira(bal?.availableKobo ?? 0)}</div>
        <div className="bal-meta">
          <span>{naira(bal?.pendingKobo ?? 0)} settling</span>
          {dest ? <span>Pays to {dest.bank_name ?? 'Bank'} ••{String(dest.account_number ?? '').slice(-4)}</span> : <span>No payout bank yet</span>}
        </div>
      </section>

      <div className="card stack" style={{ gap: 8 }}>
        <WithdrawButton disabled={!seller?.bachs_ready || !bal?.availableKobo || !dest?.usable} />
        <p className="small" style={{ margin: 0, color: payoutNote.tone === 'wait' ? 'var(--amber)' : 'var(--muted)' }}>
          {payoutNote.text}
        </p>
        <p className="small muted" style={{ margin: 0 }}>
          🔒 Your money sits in your own Bachs account, not with Konfam. Bachs charges ₦50 per payout.
        </p>
      </div>

      <PayoutBankForm
        current={dest ? { bank: dest.bank_name, last4: dest.account_number ? String(dest.account_number).slice(-4) : null, name: dest.account_name, status: dest.status } : null}
      />

      {moves.length > 0 && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 6 }}>Money moved by Konfam</div>
          <div className="list">
            {moves.map((x) => (
              <div key={x.id} className="list-item">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>{x.toShop ? '+' : '−'}{naira(x.amountKobo)}</div>
                  <div className="small muted">
                    {x.toShop ? 'Konfam sent to your balance' : 'Moved from your balance to Konfam'}
                    {x.description ? ` · ${x.description}` : ''} · {when(x.created_at)}
                  </div>
                </div>
                <span className={`tag ${x.status === 'paid' ? 'paid' : 'pending'}`}>{x.status}</span>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ margin: '10px 0 0' }}>Every time Konfam moves money to or from your balance, it shows here.</p>
        </div>
      )}

      <div className="card">
        <div className="small muted" style={{ marginBottom: 6 }}>Recent payouts</div>
        {payouts.length === 0 ? (
          <p className="small muted" style={{ margin: '8px 0' }}>No payouts yet.</p>
        ) : (
          <div className="list">
            {payouts.map((p) => (
              <div key={p.id} className="list-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{naira(p.amountKobo)}</div>
                  <div className="small muted">{when(p.created_at)}{p.feeKobo ? ` · fee ${naira(p.feeKobo)}` : ''}</div>
                </div>
                <span className={`tag ${p.status === 'completed' || p.status === 'paid' ? 'paid' : p.status === 'failed' ? 'failed' : 'pending'}`}>
                  {p.status === 'completed' || p.status === 'paid' ? 'in bank' : p.status}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="small muted" style={{ margin: '10px 0 0' }}>
          Figures come straight from Bachs. Cash and POS aren&rsquo;t included — they don&rsquo;t go through Bachs.
        </p>
      </div>
    </main>
  );
}

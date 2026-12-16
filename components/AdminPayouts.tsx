import { naira } from '@/lib/format';
import { balance, listPayouts, payoutDestinations, pickDestination, type Payout } from '@/lib/bachs';
import RetryPayoutButton from '@/components/RetryPayoutButton';

type Shop = { id: string; name: string; account: string; payoutMode: string };

function ago(iso?: string | null) {
  if (!iso) return '';
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000);
  return h < 1 ? 'just now' : h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

const isPaid = (p: Payout) => p.status === 'completed' || p.status === 'paid';

/** Live from Bachs: each shop's balance, payout bank and latest payouts. Streams in after the rest of /admin. */
export default async function AdminPayouts({ shops }: { shops: Shop[] }) {
  // Smallest balance that can be paid out: Konfam's minimum plus the ₦50 Bachs fee.
  const minKobo = Math.round((Number(process.env.BACHS_PAYOUT_MIN_NAIRA ?? '1000') + Number(process.env.BACHS_PAYOUT_FEE_NAIRA ?? '50')) * 100);
  const rows = await Promise.all(
    shops.slice(0, 60).map(async (s) => {
      const [bal, pays, dests] = await Promise.all([
        balance(s.account).catch(() => null),
        listPayouts(s.account).catch(() => [] as Payout[]),
        payoutDestinations(s.account).catch(() => null),
      ]);
      const dest = dests ? pickDestination(dests) : null;
      const failed = pays.filter((p) => p.status === 'failed');
      return { s, bal, last: pays[0] ?? null, failed: failed.length, dest, destsKnown: dests !== null };
    })
  );
  // Problems first: failed payouts, no usable bank, then most money waiting.
  rows.sort((a, b) => {
    const score = (r: (typeof rows)[number]) => (r.failed ? 2 : 0) + (r.dest?.usable ? 0 : 1);
    return score(b) - score(a) || (b.bal?.availableKobo ?? 0) - (a.bal?.availableKobo ?? 0);
  });
  const waiting = rows.reduce((t, r) => t + (r.bal?.availableKobo ?? 0), 0);

  return (
    <section className="card stack" style={{ gap: 10 }}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <div>
          <b>Payouts</b>
          <div className="small muted">Live from Bachs · {naira(waiting)} waiting in shops&rsquo; balances</div>
        </div>
      </div>
      {rows.length === 0 && <p className="small muted">No shops on Bachs yet.</p>}
      <div className="list">
        {rows.map(({ s, bal, last, failed, dest, destsKnown }) => (
          <div key={s.id} className="admin-shop">
            <div className="stack" style={{ gap: 4, minWidth: 0 }}>
              <div style={{ fontWeight: 800 }}>{s.name}</div>
              <div className="admin-chips">
                {!destsKnown ? (
                  <span className="tag pending">bank unknown</span>
                ) : !dest ? (
                  <span className="tag failed">no payout bank</span>
                ) : (
                  <span className={`tag ${dest.usable ? 'paid' : 'pending'}`}>
                    {dest.bank_name ?? 'Bank'} ••{String(dest.account_number ?? '').slice(-4)}{dest.usable ? '' : ' · in review'}
                  </span>
                )}
                {failed > 0 && <span className="tag failed">{failed} failed payout{failed === 1 ? '' : 's'}</span>}
                <span className="tag bank">{s.payoutMode === 'manual' ? 'manual payout' : 'nightly'}</span>
              </div>
              <div className="small muted">
                {last
                  ? `Last payout ${naira(last.amountKobo)} · ${isPaid(last) ? 'in bank' : last.status} · ${ago(last.created_at)}`
                  : 'No payouts yet'}
              </div>
            </div>
            <div className="stack" style={{ gap: 4, textAlign: 'right', flexShrink: 0, alignItems: 'flex-end' }}>
              <div style={{ fontWeight: 800 }}>{bal ? naira(bal.availableKobo) : '—'}</div>
              <div className="small muted">{bal?.pendingKobo ? `${naira(bal.pendingKobo)} settling` : 'available'}</div>
              {(bal?.availableKobo ?? 0) >= minKobo && dest?.usable && <RetryPayoutButton sellerId={s.id} name={s.name} />}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

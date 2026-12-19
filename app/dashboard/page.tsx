import Link from 'next/link';
import { requireMember } from '@/lib/membership';
import { naira, startOfTodayLagos, timeLagos, shortName, type Sale } from '@/lib/format';
import NewSaleForm from '@/components/NewSaleForm';
import SignOutButton from '@/components/SignOutButton';
import EnableNotifications from '@/components/EnableNotifications';
import OwnerLiveFeed from '@/components/OwnerLiveFeed';
import { pricingConfig } from '@/lib/pricing';
import { createAdmin } from '@/lib/supabase/admin';
import OwnerTabs from '@/components/OwnerTabs';
import { activeItems } from '@/lib/items';
import { asVoice } from '@/lib/voice';
import TillEntries from '@/components/TillEntries';
import SetupChecklist from '@/components/SetupChecklist';
import { getSetup } from '@/lib/setup';
import { isAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Lagos' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const IP = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const QA = {
  pay: <svg {...IP}><rect x="5" y="2.5" width="14" height="19" rx="3" /><path d="M9 7h6" /><path d="M9 11h.01M12 11h.01M15 11h.01M9 14.5h.01M12 14.5h.01M15 14.5h.01M9 18h6" /></svg>,
  money: <svg {...IP}><rect x="2.5" y="6" width="19" height="13" rx="3" /><path d="M2.5 10h19" /><path d="M16 15h2" /></svg>,
  reports: <svg {...IP}><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></svg>,
  sign: <svg {...IP}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4" /><path d="M8 20h8" /><path d="M7 8h10M7 12h6" /></svg>,
  cash: <svg {...IP}><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9v.01M18 15v.01" /></svg>,
  help: <svg {...IP}><circle cx="12" cy="12" r="9.5" /><path d="M10 15.5 15.5 12 10 8.5z" /></svg>,
};

export default async function Dashboard() {
  const { supabase, user, m } = await requireMember();

  if (m.role === 'disabled') {
    return (
      <main className="wrap stack">
        <div className="row">
          <div className="brand"><span className="dot" /> {m.businessName}</div>
          <SignOutButton />
        </div>
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Access removed</h2>
          <p className="muted" style={{ margin: 0 }}>
            Your cashier access to {m.businessName} has been turned off. Speak to the owner.
          </p>
        </div>
      </main>
    );
  }

  const isOwner = m.role === 'owner';

  // All of the dashboard's reads at once (they don't depend on each other), instead of one after another.
  const since = startOfTodayLagos().toISOString();
  const admin = createAdmin();
  let q = supabase.from('sales').select('*').eq('seller_id', m.sellerId).gte('created_at', since).order('created_at', { ascending: false }).limit(150);
  if (!isOwner) q = q.eq('created_by', user.id); // RLS already limits cashiers; this makes intent explicit
  let bq = supabase
    .from('bills')
    .select('id, total_kobo, note, created_at, created_by_name')
    .eq('seller_id', m.sellerId)
    .eq('status', 'open')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20);
  if (!isOwner) bq = bq.eq('created_by', user.id);
  let tq = supabase
    .from('till_entries')
    .select('id, kind, amount_kobo, note, created_at, created_by_name')
    .eq('seller_id', m.sellerId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(100);
  if (!isOwner) tq = tq.eq('created_by', user.id);

  const [{ data: sales }, items, { data: countersData }, { data: openBillsData }, { data: shopRow }, { data: tillData }, setupSteps] = await Promise.all([
    q,
    activeItems(m.sellerId),
    admin.from('counters').select('id, name').eq('seller_id', m.sellerId).eq('active', true).not('paired_at', 'is', null).order('created_at'),
    bq,
    admin.from('sellers').select('shop_code, voice_lang, provider, bachs_ready, bachs_status, plan_until, bank_name, account_number').eq('id', m.sellerId).maybeSingle(),
    tq,
    isOwner ? getSetup(m.sellerId) : Promise.resolve(null),
  ]);

  const list = (sales ?? []) as Sale[];
  const counters = countersData ?? [];
  const openBills = openBillsData ?? [];
  const paid = list.filter((s) => s.status === 'paid');
  const total = paid.reduce((sum, s) => sum + (s.paid_amount_kobo ?? s.amount_kobo), 0);
  const till = (tillData ?? []) as { id: string; kind: 'cash' | 'pos'; amount_kobo: number; note: string | null; created_at: string; created_by_name: string | null }[];
  const shopCode = shopRow?.shop_code ?? '';
  const settle = isOwner && shopRow?.account_number ? `${shopRow.bank_name ?? 'Bank'} •••${String(shopRow.account_number).slice(-4)}` : '';

  return (
    <main className="wrap stack">
      <div className="row">
        <div>
          <div className="small muted">{greeting()}, {isOwner ? 'boss' : m.displayName.split(' ')[0]}</div>
          <div className="brand" style={{ marginTop: 2 }}><span className="dot" /> {m.businessName}</div>
        </div>
        <SignOutButton />
      </div>

      <section className="bal-card" aria-label="Today's confirmed money">
        <div className="bal-label">
          {isOwner ? 'Confirmed today · all staff' : 'You confirmed today'}
          <span className="bal-chip" style={{ marginLeft: 'auto' }}>{paid.length} paid</span>
        </div>
        <div className="bal-amount">{naira(total)}</div>
        <div className="bal-meta">
          <span>{shopCode ? <>Shop code <b style={{ color: '#fff', letterSpacing: '.08em' }}>{shopCode}</b></> : isOwner ? 'Owner' : `Cashier · ${m.displayName}`}</span>
          {settle ? <Link href="/money">Pays to {settle} →</Link> : isOwner ? <Link href="/money">Add payout bank →</Link> : null}
        </div>
      </section>

      <nav className="qa" aria-label="Quick actions">
        <a href="#new-sale"><i>{QA.pay}</i>Take payment</a>
        {isOwner ? <Link href="/money"><i>{QA.money}</i>Money</Link> : <a href="#sales"><i>{QA.reports}</i>My sales</a>}
        {isOwner ? <Link href="/reports"><i>{QA.reports}</i>Reports</Link> : <a href="#till"><i>{QA.cash}</i>Cash / POS</a>}
        {isOwner ? <Link href="/sign"><i>{QA.sign}</i>Counter sign</Link> : <Link href="/how-to"><i>{QA.help}</i>How-to</Link>}
      </nav>

      {isOwner && <OwnerTabs active="/dashboard" />}
      {isAdmin(user.email) && (
        <Link href="/admin" className="card row small" style={{ textDecoration: 'none', borderColor: 'var(--green)' }}>
          <span><b>Konfam admin</b> · all shops, sales and money</span>
          <span className="muted">→</span>
        </Link>
      )}

      {isOwner && setupSteps && <SetupChecklist steps={setupSteps} />}

      {!isOwner && shopRow?.provider === 'bachs' && !shopRow.bachs_ready && (
        <div className="card stack" style={{ borderColor: 'var(--amber)' }}>
          <b>
            {shopRow.bachs_status === 'rejected'
              ? 'Bachs could not verify this business'
              : shopRow.bachs_status === 'checking'
                ? 'Bachs is checking your details'
                : 'Finish verifying your business to start taking payments'}
          </b>
          <span className="small muted">
            {shopRow.bachs_status === 'rejected'
              ? 'Email support@konfam.xyz and we’ll find out why and what you can do next.'
              : shopRow.bachs_status === 'checking'
                ? 'A person at Bachs reviews every new business, so there’s no fixed time. The owner gets an email the moment it’s approved.'
                : 'Bachs, our payment partner, needs your BVN, a quick ID check and the bank account your money is paid into.'}
          </span>
          {isOwner && shopRow.bachs_status !== 'rejected' && (
            <div className="row" style={{ gap: 8, justifyContent: 'flex-start' }}>
              {shopRow.bachs_status !== 'checking' && <a className="btn small" href="/api/bachs/onboarding-link">Finish verification</a>}
              <a className="btn ghost small" href="/api/bachs/refresh">Check again</a>
            </div>
          )}
        </div>
      )}

      <div id="new-sale" />
      <NewSaleForm
        cfg={shopRow?.plan_until && Date.parse(shopRow.plan_until) > Date.now() ? { ...pricingConfig(shopRow?.provider), platformPercent: 0 } : pricingConfig(shopRow?.provider)}
        showFees={isOwner}
        items={items.map(({ id, name, price_kobo }) => ({ id, name, price_kobo }))}
        counters={counters}
      />

      {isOwner && <div id="alerts" style={{ scrollMarginTop: 16 }}><EnableNotifications /></div>}
      {isOwner && <OwnerLiveFeed sellerId={m.sellerId} ownerId={user.id} voice={asVoice(shopRow?.voice_lang)} />}

      {openBills.length > 0 && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 4 }}>Open split bills</div>
          <div className="list">
            {openBills.map((b) => (
              <Link key={b.id} href={`/bill/${b.id}`} className="list-item">
                <div>
                  <div style={{ fontWeight: 700 }}>{naira(b.total_kobo)}</div>
                  <div className="small muted">
                    {timeLagos(b.created_at)}
                    {isOwner && b.created_by_name ? ` · ${b.created_by_name}` : ''}
                    {b.note ? ` · ${b.note}` : ''}
                  </div>
                </div>
                <span className="tag pending">open</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div id="till" />
      <TillEntries entries={till} isOwner={isOwner} />

      <div className="card" id="sales" style={{ scrollMarginTop: 16 }}>
        <div className="sec-title">{isOwner ? 'Today’s sales' : 'Your sales today'}</div>
        {list.length === 0 ? (
          <p className="muted small" style={{ margin: '8px 0' }}>No sales yet today.</p>
        ) : (
          <div className="list">
            {list.map((s) => (
              <Link key={s.id} href={`/sale/${s.id}`} className="list-item">
                <div>
                  <div style={{ fontWeight: 700 }}>{naira(s.paid_amount_kobo ?? s.amount_kobo)}</div>
                  <div className="small muted">
                    {timeLagos(s.created_at)}
                    {isOwner && s.created_by_name ? ` · ${s.created_by_name}` : ''}
                    {s.payer_name ? ` · from ${shortName(s.payer_name)}` : ''}
                    {s.note ? ` · ${s.note}` : ''}
                  </div>
                </div>
                <span className="row" style={{ gap: 6 }}>
                  {isOwner && s.settled_at && <span className="tag bank" title="Paid into your bank">🏦</span>}
                  <span className={`tag ${s.status}`}>{s.status}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
      <Link href="/close" className="btn ghost">🔒 Close my till for today</Link>
    </main>
  );
}

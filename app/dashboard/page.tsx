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

  // RLS already limits cashiers to their own sales; the filter makes intent explicit.
  let q = supabase
    .from('sales')
    .select('*')
    .eq('seller_id', m.sellerId)
    .gte('created_at', startOfTodayLagos().toISOString())
    .order('created_at', { ascending: false })
    .limit(150);
  if (!isOwner) q = q.eq('created_by', user.id);
  const { data: sales } = await q;

  const list = (sales ?? []) as Sale[];
  const items = await activeItems(m.sellerId);
  const { data: countersData } = await createAdmin()
    .from('counters')
    .select('id, name')
    .eq('seller_id', m.sellerId)
    .eq('active', true)
    .not('paired_at', 'is', null)
    .order('created_at');
  const counters = countersData ?? [];
  let bq = supabase
    .from('bills')
    .select('id, total_kobo, note, created_at, created_by_name')
    .eq('seller_id', m.sellerId)
    .eq('status', 'open')
    .gte('created_at', startOfTodayLagos().toISOString())
    .order('created_at', { ascending: false })
    .limit(20);
  if (!isOwner) bq = bq.eq('created_by', user.id);
  const { data: openBillsData } = await bq;
  const openBills = openBillsData ?? [];
  const paid = list.filter((s) => s.status === 'paid');
  const total = paid.reduce((sum, s) => sum + (s.paid_amount_kobo ?? s.amount_kobo), 0);

  const { data: shopRow } = await createAdmin().from('sellers').select('shop_code, voice_lang, provider, bachs_ready, bachs_status, plan_until').eq('id', m.sellerId).maybeSingle();
  let tq = supabase
    .from('till_entries')
    .select('id, kind, amount_kobo, note, created_at, created_by_name')
    .eq('seller_id', m.sellerId)
    .gte('created_at', startOfTodayLagos().toISOString())
    .order('created_at', { ascending: false })
    .limit(100);
  if (!isOwner) tq = tq.eq('created_by', user.id);
  const { data: tillData } = await tq;
  const till = (tillData ?? []) as { id: string; kind: 'cash' | 'pos'; amount_kobo: number; note: string | null; created_at: string; created_by_name: string | null }[];
  const shopCode = shopRow?.shop_code ?? '';

  let settle = '';
  if (isOwner) {
    const { data: seller } = await supabase
      .from('sellers')
      .select('bank_name, account_number')
      .eq('id', m.sellerId)
      .maybeSingle();
    if (seller?.account_number) settle = `${seller.bank_name ?? 'Bank'} •••${String(seller.account_number).slice(-4)}`;
  }

  return (
    <main className="wrap stack">
      <div className="row">
        <div>
          <div className="brand"><span className="dot" /> {m.businessName}</div>
          <div className="small muted" style={{ marginTop: 2 }}>
            {isOwner ? 'Owner' : `Cashier · ${m.displayName}`}
            {shopCode && <> · code <b style={{ color: 'var(--text)' }}>{shopCode}</b></>}
          </div>
        </div>
        <SignOutButton />
      </div>

      {isOwner && <OwnerTabs active="/dashboard" />}
      {isAdmin(user.email) && (
        <Link href="/admin" className="card row small" style={{ textDecoration: 'none', borderColor: 'var(--green)' }}>
          <span><b>Konfam admin</b> · all shops, sales and money</span>
          <span className="muted">→</span>
        </Link>
      )}

      {isOwner && <SetupChecklist steps={await getSetup(m.sellerId)} />}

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
              ? 'Contact support@bachs.io, or reply to your Konfam welcome email.'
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

      {isOwner && (
        <Link href="/sign" className="card row small" style={{ textDecoration: 'none' }}>
          <span>🪧 Print your counter sign with shop code <b>{shopCode}</b></span>
          <span className="muted">→</span>
        </Link>
      )}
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

      <div className="card">
        <div className="row">
          <div>
            <div className="small muted">{isOwner ? 'Confirmed today (all staff)' : 'You confirmed today'}</div>
            <div className="total">{naira(total)}</div>
          </div>
          <div className="small muted" style={{ textAlign: 'right' }}>
            {paid.length} paid
            {settle && (<><br /><Link href="/money" style={{ color: 'inherit' }}>settles to {settle} →</Link></>)}
          </div>
        </div>
      </div>

      <TillEntries entries={till} isOwner={isOwner} />

      <div className="card">
        <div className="small muted" style={{ marginBottom: 4 }}>{isOwner ? 'Today’s sales' : 'Your sales today'}</div>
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

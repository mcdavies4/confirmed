import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { naira } from '@/lib/format';
import { pricingConfig, platformFee } from '@/lib/pricing';
import { planActive } from '@/lib/plan';
import { isAdmin } from '@/lib/admin';
import AdminTransfer from '@/components/AdminTransfer';
import AdminPayouts from '@/components/AdminPayouts';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Konfam admin', robots: { index: false } };

const DAY = 86_400_000;


function ago(iso?: string | null) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(m, 1)}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function lagosDay(iso: string) {
  return new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);
}

type Shop = {
  id: string;
  name: string;
  email: string;
  created_at: string;
  verified: boolean;
  bachsStatus: string | null;
  bank: string | null;
  plan: boolean;
  payoutMode: string;
  cashiers: number;
  cashiersJoined: number;
  counters: number;
  paid30: number;
  value30: number;
  paidAll: number;
  valueAll: number;
  lastPaid: string | null;
  missing: string | null; // the first setup step not done yet
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { user } = await getUser();
  if (!user || !isAdmin(user.email)) notFound();
  const { f = 'all', q = '' } = await searchParams;

  const db = createAdmin();
  const since30 = new Date(Date.now() - 30 * DAY).toISOString();

  const [sellersR, salesR, paidAllR, staffR, countersR, plansR, usersR] = await Promise.all([
    db.from('sellers').select('id, business_name, created_at, provider, bachs_account_id, bachs_ready, bachs_status, bank_name, account_number, plan_until, payout_mode'),
    db.from('sales').select('id, seller_id, amount_kobo, paid_amount_kobo, status, created_at, paid_at, created_by_name').gte('created_at', since30).order('created_at', { ascending: false }).limit(20000),
    db.from('sales').select('seller_id, amount_kobo, paid_amount_kobo, paid_at').eq('status', 'paid').limit(100000),
    db.from('staff').select('seller_id, active, joined_at'),
    db.from('counters').select('seller_id, paired_at, active, last_seen'),
    db.from('plan_payments').select('seller_id, amount_kobo, paid_at').eq('status', 'paid'),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const loadError = [sellersR, salesR, paidAllR, staffR, countersR].find((r) => r.error)?.error?.message;
  const sellers = sellersR.data ?? [];
  const sales30 = salesR.data ?? [];
  const paidAll = paidAllR.data ?? [];
  const staff = staffR.data ?? [];
  const counters = countersR.data ?? [];
  const plans = plansR.data ?? [];
  const emails = new Map((usersR.data?.users ?? []).map((u) => [u.id, u.email ?? '']));
  const cfg = pricingConfig('bachs');
  const amt = (s: { paid_amount_kobo: number | null; amount_kobo: number }) => s.paid_amount_kobo ?? s.amount_kobo;

  // ---- per-shop rows ----
  const shops: Shop[] = sellers.map((s) => {
    const my30 = sales30.filter((x) => x.seller_id === s.id && x.status === 'paid');
    const myAll = paidAll.filter((x) => x.seller_id === s.id);
    const myStaff = staff.filter((x) => x.seller_id === s.id && x.active);
    const myCounters = counters.filter((x) => x.seller_id === s.id && x.active && x.paired_at);
    const lastPaid = myAll.reduce<string | null>((m, x) => (x.paid_at && (!m || x.paid_at > m) ? x.paid_at : m), null);
    const verified = !!s.bachs_ready;
    const hasBank = !!s.account_number && s.account_number !== 'pending';
    const missing = !verified
      ? 'Verify business'
      : !hasBank
        ? 'Add payout bank'
        : myStaff.length === 0 && myCounters.length === 0
          ? 'Add cashier or counter'
          : myAll.length === 0
            ? 'First paid sale'
            : null;
    return {
      id: s.id,
      name: s.business_name,
      email: emails.get(s.id) ?? '',
      created_at: s.created_at,
      verified,
      bachsStatus: s.bachs_status,
      bank: hasBank ? `${s.bank_name ?? 'Bank'} ••${String(s.account_number).slice(-4)}` : null,
      plan: planActive(s.plan_until),
      payoutMode: s.payout_mode ?? 'nightly',
      cashiers: myStaff.length,
      cashiersJoined: myStaff.filter((x) => x.joined_at).length,
      counters: myCounters.length,
      paid30: my30.length,
      value30: my30.reduce((t, x) => t + amt(x), 0),
      paidAll: myAll.length,
      valueAll: myAll.reduce((t, x) => t + amt(x), 0),
      lastPaid,
      missing,
    };
  });

  // ---- headline numbers ----
  const today = lagosDay(new Date().toISOString());
  const paid30 = sales30.filter((x) => x.status === 'paid');
  const paidToday = paid30.filter((x) => x.paid_at && lagosDay(x.paid_at) === today);
  const paid7 = paid30.filter((x) => x.paid_at && Date.parse(x.paid_at) > Date.now() - 7 * DAY);
  const planShops = new Set(shops.filter((s) => s.plan).map((s) => s.id));
  const fees30 = paid30.filter((x) => !planShops.has(x.seller_id)).reduce((t, x) => t + platformFee(amt(x), cfg), 0);
  const planRevenue30 = plans.filter((p) => p.paid_at && p.paid_at >= since30).reduce((t, p) => t + p.amount_kobo, 0);
  const active7 = new Set(paid7.map((x) => x.seller_id)).size;
  const new7 = shops.filter((s) => Date.parse(s.created_at) > Date.now() - 7 * DAY).length;
  const failed30 = sales30.filter((x) => x.status === 'failed').length;
  const expired30 = sales30.filter((x) => x.status === 'expired').length;
  const valueAll = shops.reduce((t, s) => t + s.valueAll, 0);

  // ---- setup funnel ----
  const funnel = [
    { label: 'Signed up', n: shops.length },
    { label: 'Verified with Bachs', n: shops.filter((s) => s.verified).length },
    { label: 'Payout bank added', n: shops.filter((s) => s.verified && s.bank).length },
    { label: 'Cashier or counter', n: shops.filter((s) => s.cashiers + s.counters > 0).length },
    { label: 'First paid sale', n: shops.filter((s) => s.paidAll > 0).length },
    { label: 'Sold in last 7 days', n: active7 },
  ];

  // ---- 14-day chart ----
  const days = Array.from({ length: 14 }, (_, i) => lagosDay(new Date(Date.now() - (13 - i) * DAY).toISOString()));
  const byDay = days.map((d) => {
    const xs = paid30.filter((x) => x.paid_at && lagosDay(x.paid_at) === d);
    return { d, n: xs.length, v: xs.reduce((t, x) => t + amt(x), 0) };
  });
  const maxV = Math.max(1, ...byDay.map((b) => b.v));

  // ---- filter shop list ----
  const needle = q.trim().toLowerCase();
  let list = shops.filter((s) => !needle || s.name.toLowerCase().includes(needle) || s.email.toLowerCase().includes(needle));
  if (f === 'stuck') list = list.filter((s) => s.missing && Date.parse(s.created_at) < Date.now() - DAY);
  if (f === 'active') list = list.filter((s) => s.lastPaid && Date.parse(s.lastPaid) > Date.now() - 7 * DAY);
  if (f === 'plan') list = list.filter((s) => s.plan);
  list.sort((a, b) => (b.lastPaid ?? b.created_at).localeCompare(a.lastPaid ?? a.created_at));
  const nameOf = new Map(shops.map((s) => [s.id, s.name]));
  const stuckCount = shops.filter((s) => s.missing && Date.parse(s.created_at) < Date.now() - DAY).length;

  const support = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  const filters = [
    { k: 'all', label: `All (${shops.length})` },
    { k: 'stuck', label: `Stuck (${stuckCount})` },
    { k: 'active', label: `Active 7d (${active7})` },
    { k: 'plan', label: `On plan (${planShops.size})` },
  ];

  return (
    <main className="admin-wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> Konfam admin</div>
        <Link href="/dashboard" className="small muted">My shop →</Link>
      </div>
      {loadError && <div className="error">Some data didn&rsquo;t load: {loadError}</div>}

      <section className="admin-kpis">
        <Kpi label="Paid today" value={naira(paidToday.reduce((t, x) => t + amt(x), 0))} sub={`${paidToday.length} sales`} />
        <Kpi label="Paid · 7 days" value={naira(paid7.reduce((t, x) => t + amt(x), 0))} sub={`${paid7.length} sales`} />
        <Kpi label="Paid · 30 days" value={naira(paid30.reduce((t, x) => t + amt(x), 0))} sub={`${paid30.length} sales · ${failed30} failed · ${expired30} expired`} />
        <Kpi label="Paid · all time" value={naira(valueAll)} sub={`${paidAll.length} sales`} />
        <Kpi label="Konfam fees · 30 days" value={naira(fees30)} sub="estimate, per-sale fees" accent />
        <Kpi label="Plan income · 30 days" value={naira(planRevenue30)} sub={`${planShops.size} shops on plan`} accent />
        <Kpi label="Shops" value={String(shops.length)} sub={`${new7} new this week`} />
        <Kpi label="Active shops · 7 days" value={String(active7)} sub="had a paid sale" />
      </section>

      <section className="admin-grid">
        <div className="card stack" style={{ gap: 10 }}>
          <div className="small muted">Paid sales · last 14 days (Lagos time)</div>
          <div className="admin-chart" role="img" aria-label="Paid sales value per day for the last 14 days">
            {byDay.map((b) => (
              <div key={b.d} className="admin-bar-col" title={`${b.d}: ${naira(b.v)} · ${b.n} sales`}>
                <div className="admin-bar" style={{ height: `${Math.max(2, (b.v / maxV) * 100)}%` }} />
                <span>{b.d.slice(8)}</span>
              </div>
            ))}
          </div>
          <div className="small muted">Busiest day: {naira(maxV === 1 ? 0 : maxV)}</div>
        </div>

        <div className="card stack" style={{ gap: 10 }}>
          <div className="small muted">Setup funnel · where shops drop off</div>
          {funnel.map((s) => (
            <div key={s.label} className="stack" style={{ gap: 4 }}>
              <div className="row small"><span>{s.label}</span><strong>{s.n}</strong></div>
              <div className="admin-track"><div className="admin-fill" style={{ width: `${shops.length ? (s.n / shops.length) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <div className="small muted">Shops</div>
          <form className="row" style={{ gap: 8 }}>
            <input type="hidden" name="f" value={f} />
            <label className="sr-only" htmlFor="admin-q">Search shops</label>
            <input id="admin-q" name="q" defaultValue={q} placeholder="Search name or email" className="admin-search" />
            <button className="btn small ghost" type="submit">Search</button>
          </form>
        </div>
        <nav className="tabs">
          {filters.map((x) => (
            <Link key={x.k} href={`/admin?f=${x.k}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`tab${f === x.k ? ' active' : ''}`}>{x.label}</Link>
          ))}
        </nav>
        {list.length === 0 ? (
          <p className="small muted">No shops here.</p>
        ) : (
          <div className="list">
            {list.map((s) => (
              <div key={s.id} className="admin-shop">
                <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>{s.name}</div>
                  <div className="small muted" style={{ overflowWrap: 'anywhere' }}>
                    {s.email || 'no email'} · joined {ago(s.created_at)}
                  </div>
                  <div className="admin-chips">
                    <span className={`tag ${s.verified ? 'paid' : 'pending'}`}>{s.verified ? 'verified' : (s.bachsStatus ?? 'not verified')}</span>
                    <span className={`tag ${s.bank ? 'paid' : 'pending'}`}>{s.bank ?? 'no bank'}</span>
                    <span className="tag bank">{s.cashiersJoined}/{s.cashiers} cashiers · {s.counters} counters</span>
                    {s.plan && <span className="tag cashtag">plan</span>}
                    {s.payoutMode === 'manual' && <span className="tag bank">manual payout</span>}
                  </div>
                  {s.missing && <div className="small" style={{ color: 'var(--amber)' }}>Next step: {s.missing}</div>}
                </div>
                <div className="stack" style={{ gap: 4, textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontWeight: 800 }}>{naira(s.value30)}</div>
                  <div className="small muted">{s.paid30} sales · 30d</div>
                  <div className="small muted">last sale {ago(s.lastPaid)}</div>
                  {s.email && (
                    <a className="small" href={`mailto:${s.email}?subject=${encodeURIComponent('Konfam setup — can I help?')}&body=${encodeURIComponent(`Hi ${s.name},\n\nThis is Emeka from Konfam.${s.missing ? ` I noticed the next step for your shop is: ${s.missing}.` : ''} Can I help you finish it?${support ? `\n\nWhatsApp: +${support}` : ''}\n\nEmeka`)}`}>
                      Email owner
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="small muted" style={{ marginBottom: 6 }}>Latest sales, all shops</div>
        <div className="list">
          {sales30.slice(0, 30).map((x) => (
            <div key={x.id} className="list-item">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800 }}>{naira(amt(x))}</div>
                <div className="small muted">{nameOf.get(x.seller_id) ?? 'Shop'}{x.created_by_name ? ` · ${x.created_by_name}` : ''} · {ago(x.paid_at ?? x.created_at)}</div>
              </div>
              <span className={`tag ${x.status}`}>{x.status}</span>
            </div>
          ))}
          {sales30.length === 0 && <p className="small muted">No sales in the last 30 days.</p>}
        </div>
      </section>

      <Suspense fallback={<div className="card small muted">Loading payouts from Bachs…</div>}>
        <AdminPayouts
          shops={sellers.filter((s) => s.bachs_account_id).map((s) => ({ id: s.id, name: s.business_name, account: s.bachs_account_id as string, payoutMode: s.payout_mode ?? 'nightly' }))}
        />
      </Suspense>

      <AdminTransfer
        shops={sellers.filter((s) => s.bachs_account_id).map((s) => ({ id: s.id, name: s.business_name, account: s.bachs_account_id as string }))}
      />

      <p className="small muted">Fees are estimated from Konfam&rsquo;s current pricing ({cfg.platformPercent}%, max {naira(cfg.platformCapKobo)}, free under {naira(cfg.freeUnderKobo)}); shops on the plan are left out. Bachs shows the exact figures.</p>
    </main>
  );
}

function Kpi({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="card stack" style={{ gap: 4, padding: 16 }}>
      <div className="small muted">{label}</div>
      <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: '-0.02em', color: accent ? 'var(--green)' : undefined }}>{value}</div>
      <div className="small muted">{sub}</div>
    </div>
  );
}

import { createAdmin } from '@/lib/supabase/admin';
import { lagosDayRange, naira } from '@/lib/format';

type Snap = { name: string; qty: number; price_kobo: number };

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type DaySummary = {
  date: string;
  businessName: string;
  shopCode: string;
  transferKobo: number;
  transferCount: number;
  cashKobo: number;
  posKobo: number;
  notPaid: number;
  openBills: number;
  byPerson: { name: string; transfer: number; cash: number; pos: number }[];
  closes: { name: string; expected: number; counted: number; diff: number }[];
  notClosed: string[];
  topItems: { name: string; qty: number; kobo: number }[];
  settledKobo: number;
};

export async function buildDaySummary(sellerId: string, date: string): Promise<DaySummary | null> {
  const admin = createAdmin();
  const r = lagosDayRange(date);
  const { data: seller } = await admin.from('sellers').select('business_name, shop_code').eq('id', sellerId).maybeSingle();
  if (!seller) return null;

  const [{ data: sales }, { data: entries }, { data: closes }, { data: bills }, { data: payouts }] = await Promise.all([
    admin.from('sales').select('status, amount_kobo, paid_amount_kobo, created_by_name, items, bill_id').eq('seller_id', sellerId).gte('created_at', r.start).lt('created_at', r.end),
    admin.from('till_entries').select('kind, amount_kobo, created_by_name, items').eq('seller_id', sellerId).gte('created_at', r.start).lt('created_at', r.end),
    admin.from('closes').select('staff_name, expected_cash_kobo, counted_cash_kobo, difference_kobo').eq('seller_id', sellerId).eq('business_date', r.date),
    admin.from('bills').select('status, items').eq('seller_id', sellerId).gte('created_at', r.start).lt('created_at', r.end),
    admin.from('settlements').select('effective_amount_kobo, total_amount_kobo').eq('seller_id', sellerId).eq('status', 'success').gte('settlement_date', r.start).lt('settlement_date', r.end),
  ]);

  const people = new Map<string, { name: string; transfer: number; cash: number; pos: number }>();
  const person = (n: string | null) => {
    const k = n || 'Owner';
    if (!people.has(k)) people.set(k, { name: k, transfer: 0, cash: 0, pos: 0 });
    return people.get(k)!;
  };
  const items = new Map<string, { qty: number; kobo: number }>();
  const addItems = (snaps: unknown) => {
    for (const it of (Array.isArray(snaps) ? snaps : []) as Snap[]) {
      const t = items.get(it.name) ?? { qty: 0, kobo: 0 };
      t.qty += it.qty;
      t.kobo += it.qty * it.price_kobo;
      items.set(it.name, t);
    }
  };

  let transferKobo = 0, transferCount = 0, notPaid = 0;
  for (const s of sales ?? []) {
    if (s.status === 'paid') {
      const k = s.paid_amount_kobo ?? s.amount_kobo;
      transferKobo += k;
      transferCount++;
      person(s.created_by_name).transfer += k;
      if (!s.bill_id) addItems(s.items);
    } else if (s.status === 'expired' || s.status === 'failed') notPaid++;
  }
  let cashKobo = 0, posKobo = 0;
  for (const e of entries ?? []) {
    if (e.kind === 'cash') { cashKobo += e.amount_kobo; person(e.created_by_name).cash += e.amount_kobo; }
    else { posKobo += e.amount_kobo; person(e.created_by_name).pos += e.amount_kobo; }
    addItems(e.items);
  }
  for (const b of bills ?? []) if (b.status === 'paid') addItems(b.items);

  const closedNames = new Set((closes ?? []).map((c) => c.staff_name || 'Owner'));
  return {
    date: r.date,
    businessName: seller.business_name,
    shopCode: seller.shop_code ?? '',
    transferKobo,
    transferCount,
    cashKobo,
    posKobo,
    notPaid,
    openBills: (bills ?? []).filter((b) => b.status === 'open').length,
    byPerson: [...people.values()].sort((a, b) => b.transfer + b.cash + b.pos - (a.transfer + a.cash + a.pos)),
    closes: (closes ?? []).map((c) => ({
      name: c.staff_name || 'Owner',
      expected: c.expected_cash_kobo,
      counted: c.counted_cash_kobo,
      diff: c.difference_kobo,
    })),
    notClosed: [...people.keys()].filter((n) => !closedNames.has(n)),
    settledKobo: (payouts ?? []).reduce((t, p) => t + (p.effective_amount_kobo ?? p.total_amount_kobo ?? 0), 0),
    topItems: [...items.entries()].map(([name, t]) => ({ name, ...t })).sort((a, b) => b.kobo - a.kobo).slice(0, 5),
  };
}

export function hasActivity(s: DaySummary) {
  return s.transferCount > 0 || s.cashKobo > 0 || s.posKobo > 0 || s.notPaid > 0;
}

const td = 'padding:8px 6px;border-bottom:1px solid #e5e7eb;font-size:14px';
const th = 'padding:6px;text-align:left;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid #e5e7eb';

function diffText(d: number) {
  if (d === 0) return '<span style="color:#15803d;font-weight:700">Balanced</span>';
  return d < 0
    ? `<span style="color:#b91c1c;font-weight:700">${naira(-d)} short</span>`
    : `<span style="color:#b45309;font-weight:700">${naira(d)} over</span>`;
}

export function renderSummaryEmail(s: DaySummary, appUrl: string) {
  const total = s.transferKobo + s.cashKobo + s.posKobo;
  const nice = new Date(`${s.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const people = s.byPerson
    .map((p) => `<tr><td style="${td}"><b>${esc(p.name)}</b></td><td style="${td}">${naira(p.transfer)}</td><td style="${td}">${naira(p.cash)}</td><td style="${td}">${naira(p.pos)}</td></tr>`)
    .join('');
  const closes = s.closes
    .map((c) => `<tr><td style="${td}"><b>${esc(c.name)}</b></td><td style="${td}">${naira(c.expected)}</td><td style="${td}">${naira(c.counted)}</td><td style="${td}">${diffText(c.diff)}</td></tr>`)
    .join('');
  const items = s.topItems.map((i) => `<li>${i.qty}× ${esc(i.name)} — ${naira(i.kobo)}</li>`).join('');
  const warnings = [
    s.notPaid ? `${s.notPaid} sale${s.notPaid > 1 ? 's' : ''} expired or rejected — check no goods left without payment.` : '',
    s.openBills ? `${s.openBills} split bill${s.openBills > 1 ? 's are' : ' is'} still open.` : '',
    s.notClosed.length ? `Not closed yet: ${s.notClosed.map(esc).join(', ')}.` : '',
  ].filter(Boolean);

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b1f17">
  <div style="font-weight:800;font-size:18px"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#22c55e;margin-right:6px"></span>Konfam</div>
  <h1 style="font-size:22px;margin:14px 0 2px">${esc(s.businessName)}</h1>
  <div style="color:#6b7280;font-size:14px">${nice} · shop code ${s.shopCode}</div>
  <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:14px;padding:16px;margin:18px 0">
    <div style="font-size:13px;color:#15803d;font-weight:700">TOTAL TAKINGS</div>
    <div style="font-size:34px;font-weight:900;letter-spacing:-0.02em">${naira(total)}</div>
    <div style="font-size:14px;color:#374151">Transfers ${naira(s.transferKobo)} (${s.transferCount}) · Cash ${naira(s.cashKobo)} · POS ${naira(s.posKobo)}</div>
  </div>
  ${s.settledKobo ? `<div style="font-size:14px;margin:-6px 0 18px">🏦 Paid into your bank: <b>${naira(s.settledKobo)}</b> today.</div>` : ''}
  ${warnings.length ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:12px 14px;margin-bottom:18px;font-size:14px">${warnings.map((w) => `⚠️ ${w}`).join('<br>')}</div>` : ''}
  ${people ? `<h3 style="font-size:15px;margin:0 0 6px">By person</h3><table style="width:100%;border-collapse:collapse;margin-bottom:18px"><tr><th style="${th}">Name</th><th style="${th}">Transfers</th><th style="${th}">Cash</th><th style="${th}">POS</th></tr>${people}</table>` : ''}
  ${closes ? `<h3 style="font-size:15px;margin:0 0 6px">Till close (cash)</h3><table style="width:100%;border-collapse:collapse;margin-bottom:18px"><tr><th style="${th}">Name</th><th style="${th}">Expected</th><th style="${th}">Counted</th><th style="${th}">Result</th></tr>${closes}</table>` : ''}
  ${items ? `<h3 style="font-size:15px;margin:0 0 6px">Top items</h3><ul style="margin:0 0 18px;padding-left:20px;font-size:14px;line-height:1.6">${items}</ul>` : ''}
  <a href="${appUrl}/reports?date=${s.date}" style="display:inline-block;background:#22c55e;color:#052e16;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:12px">Open full report</a>
  <p style="font-size:12px;color:#9ca3af;margin-top:22px">Transfers are confirmed by the payment provider, never by screenshots or SMS. Cash and POS are what your staff recorded. Turn this email off in Konfam → Settings.</p>
</div>`;

  const subject = `${s.businessName}: ${naira(total)} today${s.closes.some((c) => c.diff < 0) ? ' · ⚠️ till short' : ''}`;
  return { subject, html };
}

export async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.SUMMARY_FROM;
  if (!key || !from) throw new Error('Set RESEND_API_KEY and SUMMARY_FROM to send emails');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    // Replies go to the support inbox when one is set (SUPPORT_EMAIL), so the support agent sees them.
    body: JSON.stringify({ from, to, subject, html, ...(process.env.SUPPORT_EMAIL ? { reply_to: process.env.SUPPORT_EMAIL } : {}) }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text().catch(() => '')}`);
}

export async function ownerEmail(sellerId: string) {
  const { data } = await createAdmin().auth.admin.getUserById(sellerId);
  return data.user?.email ?? null;
}

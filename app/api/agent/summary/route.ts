import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { createAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Read-only health summary for Konfam's ops agents. Counts and shop names only: no emails, phones,
 * account numbers or payer names. Needs AGENT_READ_TOKEN as ?key= or "Authorization: Bearer".
 */
function allowed(request: Request) {
  const want = process.env.AGENT_READ_TOKEN?.trim();
  if (!want || want.length < 24) return false;
  const url = new URL(request.url);
  const got = (request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || url.searchParams.get('key') || '').trim();
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const naira = (kobo: number) => Math.round(kobo / 100);
const hoursAgo = (iso: string | null) => (iso ? Math.round((Date.now() - Date.parse(iso)) / 36e5) : null);

export async function GET(request: Request) {
  if (!allowed(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const admin = createAdmin();
  // ?days=7 for a weekly view (1–31). The daily agent uses the default of 1.
  const days = Math.min(31, Math.max(1, Number(new URL(request.url).searchParams.get('days')) || 1));
  const since = new Date(Date.now() - days * 24 * 36e5).toISOString();
  const prevSince = new Date(Date.now() - 2 * days * 24 * 36e5).toISOString();
  const week = new Date(Date.now() - 7 * 24 * 36e5).toISOString();

  const [{ data: sales24 }, { data: pending }, { data: sellers }, { data: paidWeek }, { data: prevPaid }] = await Promise.all([
    admin.from('sales').select('seller_id, status, amount_kobo, paid_amount_kobo, created_at, paid_at').gte('created_at', since).limit(10000),
    admin.from('sales').select('id, seller_id, amount_kobo, expires_at, created_at, provider').eq('status', 'pending').limit(2000),
    admin.from('sellers').select('id, business_name, created_at, provider, bachs_ready, bachs_status, bachs_checked_at, plan_until').limit(5000),
    admin.from('sales').select('seller_id').eq('status', 'paid').gte('paid_at', week).limit(20000),
    admin.from('sales').select('seller_id, amount_kobo, paid_amount_kobo').eq('status', 'paid').gte('created_at', prevSince).lt('created_at', since).limit(20000),
  ]);

  const shopName = new Map((sellers ?? []).map((s) => [s.id, s.business_name]));
  const s24 = sales24 ?? [];
  const paid24 = s24.filter((s) => s.status === 'paid');

  // Pending sales whose window closed more than 10 minutes ago: the webhook or the expiry check missed them.
  const stuck = (pending ?? [])
    .filter((s) => s.expires_at && Date.now() - Date.parse(s.expires_at) > 10 * 60_000)
    .map((s) => ({ shop: shopName.get(s.seller_id) ?? '?', amount: naira(s.amount_kobo), provider: s.provider, hours_past_expiry: hoursAgo(s.expires_at) }));

  const soldThisWeek = new Set((paidWeek ?? []).map((s) => s.seller_id));
  const everSold = new Set<string>();
  {
    const { data } = await admin.from('sales').select('seller_id').eq('status', 'paid').limit(50000);
    for (const r of data ?? []) everSold.add(r.seller_id);
  }
  const shops = sellers ?? [];
  const waiting = shops
    .filter((s) => s.provider === 'bachs' && !s.bachs_ready)
    .map((s) => ({ shop: s.business_name, status: s.bachs_status ?? 'not started', days_since_signup: Math.floor((hoursAgo(s.created_at) ?? 0) / 24) }))
    .sort((a, b) => b.days_since_signup - a.days_since_signup);

  // Slowest confirmations in the last day (sale created → paid), to spot delays.
  const waits = paid24
    .filter((s) => s.paid_at)
    .map((s) => Math.round((Date.parse(s.paid_at!) - Date.parse(s.created_at)) / 1000))
    .sort((a, b) => a - b);

  return NextResponse.json(
    {
      generated_at: new Date().toISOString(),
      [days === 1 ? 'last_24h' : `last_${days}_days`]: {
        sales_created: s24.length,
        sales_paid: paid24.length,
        paid_volume_naira: naira(paid24.reduce((n, s) => n + (s.paid_amount_kobo ?? s.amount_kobo), 0)),
        expired: s24.filter((s) => s.status === 'expired').length,
        failed_wrong_amount: s24.filter((s) => s.status === 'failed').length,
        still_pending: s24.filter((s) => s.status === 'pending').length,
        median_seconds_create_to_paid: waits.length ? waits[Math.floor(waits.length / 2)] : null,
        new_shops: shops.filter((s) => s.created_at >= since).map((s) => s.business_name),
        shops_with_paid_sales: new Set(paid24.map((s) => s.seller_id)).size,
        top_shops_by_volume: Object.entries(
          paid24.reduce<Record<string, number>>((m, s) => ((m[s.seller_id] = (m[s.seller_id] ?? 0) + (s.paid_amount_kobo ?? s.amount_kobo)), m), {})
        )
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id, k]) => ({ shop: shopName.get(id) ?? '?', paid_volume_naira: naira(k) })),
      },
      previous_period: {
        sales_paid: (prevPaid ?? []).length,
        paid_volume_naira: naira((prevPaid ?? []).reduce((n, s) => n + (s.paid_amount_kobo ?? s.amount_kobo), 0)),
        shops_with_paid_sales: new Set((prevPaid ?? []).map((s) => s.seller_id)).size,
      },
      stuck_pending_sales: { count: stuck.length, examples: stuck.slice(0, 10) },
      shops: {
        total: shops.length,
        verified: shops.filter((s) => s.bachs_ready).length,
        sold_in_last_7_days: soldThisWeek.size,
        verified_never_sold: shops.filter((s) => s.bachs_ready && !everSold.has(s.id)).map((s) => s.business_name).slice(0, 20),
        waiting_verification: { count: waiting.length, shops: waiting.slice(0, 20) },
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

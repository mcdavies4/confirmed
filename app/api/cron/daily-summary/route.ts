import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { buildDaySummary, hasActivity, ownerEmail, renderSummaryEmail, sendEmail } from '@/lib/summary';
import { todayLagosISODate } from '@/lib/format';
import { syncSettlements } from '@/lib/settlements';
import { payoutAvailable } from '@/lib/bachs';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Vercel Cron, 21:00 UTC = 22:00 Lagos. Vercel sends "Authorization: Bearer $CRON_SECRET".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const date = todayLagosISODate();
  const appUrl = process.env.APP_URL || new URL(request.url).origin;
  // Nightly payout: one Bachs payout fee a day instead of one per sale. Runs before the summary email.
  let payouts = 0;
  const { data: nightly } = await createAdmin()
    .from('sellers')
    .select('id, bachs_account_id')
    .eq('provider', 'bachs')
    .eq('bachs_ready', true)
    .eq('payout_mode', 'nightly');
  for (const s of nightly ?? []) {
    if (!s.bachs_account_id) continue;
    const r = await payoutAvailable(s.bachs_account_id, `KNIGHT-${date}-${s.id.slice(0, 8)}`).catch((e) => {
      console.warn('[nightly payout]', s.id, (e as Error).message);
      return null;
    });
    if (r && !r.skipped) payouts++;
  }

  const { data: sellers } = await createAdmin().from('sellers').select('id').eq('email_summary', true);

  let sent = 0, skipped = 0, failed = 0;
  for (const s of sellers ?? []) {
    try {
      await syncSettlements(s.id, { force: true });
      const summary = await buildDaySummary(s.id, date);
      if (!summary || !hasActivity(summary)) { skipped++; continue; }
      const to = await ownerEmail(s.id);
      if (!to) { skipped++; continue; }
      const { subject, html } = renderSummaryEmail(summary, appUrl);
      await sendEmail(to, subject, html);
      sent++;
    } catch {
      failed++;
    }
  }
  return NextResponse.json({ date, sent, skipped, failed, payouts });
}

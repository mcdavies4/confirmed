import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { buildDaySummary, ownerEmail, renderSummaryEmail, sendEmail } from '@/lib/summary';
import { todayLagosISODate } from '@/lib/format';

// Owner: "send me today's summary now".
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const to = await ownerEmail(auth.m.sellerId);
  const s = await buildDaySummary(auth.m.sellerId, todayLagosISODate());
  if (!to || !s) return NextResponse.json({ error: 'No email on this account' }, { status: 400 });

  try {
    const { subject, html } = renderSummaryEmail(s, new URL(request.url).origin);
    await sendEmail(to, subject, html);
    return NextResponse.json({ ok: true, to });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

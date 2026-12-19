import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { findNudges, sendNudge } from '@/lib/onboarding';
import { emailAdmins } from '@/lib/payoutAlerts';

export const runtime = 'nodejs';
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Vercel Cron, 09:00 UTC = 10:00 Lagos. Sends each stuck shop one email about its next setup step.
// ?dry=1 with the agent read key lists who would be emailed today, without sending anything; add &all=1 to see every shop's next step.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const auth = request.headers.get('authorization') ?? '';
  const cron = process.env.CRON_SECRET;
  const agent = process.env.AGENT_READ_TOKEN?.trim();
  const isCron = !!cron && same(auth, `Bearer ${cron}`);
  const dry = url.searchParams.get('dry') === '1';
  const isAgentDry = dry && !!agent && agent.length >= 24 && same(url.searchParams.get('key') ?? '', agent);
  if (!isCron && !isAgentDry) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const nudges = await findNudges(new Date(), dry && url.searchParams.get('all') === '1');
  if (dry) return NextResponse.json({ would_email: nudges.map(({ business, day, step }) => ({ business, day, step })) });

  const sent: string[] = [];
  for (const n of nudges) {
    const ok = await sendNudge(n).catch((e) => (console.warn('[onboarding]', n.sellerId, (e as Error).message), false));
    if (ok) sent.push(`${n.business}: day ${n.day}, ${n.step}`);
  }
  if (sent.length) await emailAdmins(`Onboarding coach: ${sent.length} nudge${sent.length > 1 ? 's' : ''} sent`, sent).catch(() => null);
  return NextResponse.json({ sent: sent.length });
}

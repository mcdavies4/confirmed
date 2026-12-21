import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { hashToken, newToken, normaliseCode } from '@/lib/counter';
import { clientIp, rateLimited, tooMany } from '@/lib/rateLimit';

// Public: a counter device exchanges a one-time pairing code for its own long-lived token.
export async function POST(request: Request) {
  if (rateLimited(`pair:${clientIp(request)}`, 10, 60_000)) return tooMany();
  const body = await request.json().catch(() => ({}));
  const code = normaliseCode(String(body.code ?? ''));
  if (!code) return NextResponse.json({ error: 'Enter the 6-character code from the owner’s Settings' }, { status: 400 });

  const admin = createAdmin();
  const { data: c } = await admin
    .from('counters')
    .select('id, name, pair_expires_at, sellers(business_name)')
    .eq('pair_code', code)
    .maybeSingle();
  if (!c || !c.pair_expires_at || Date.parse(c.pair_expires_at) < Date.now()) {
    return NextResponse.json({ error: 'That code is wrong or has expired. Ask the owner for a new one.' }, { status: 400 });
  }

  const token = newToken();
  const { error } = await admin
    .from('counters')
    .update({
      token_hash: hashToken(token),
      pair_code: null,
      pair_expires_at: null,
      paired_at: new Date().toISOString(),
      last_seen: new Date().toISOString(),
      active: true,
    })
    .eq('id', c.id)
    .eq('pair_code', code); // one-time: fails if someone else used it first
  if (error) return NextResponse.json({ error: 'Could not pair. Try a new code.' }, { status: 500 });

  const seller = c.sellers as unknown as { business_name: string } | null;
  return NextResponse.json({ token, name: c.name, business: seller?.business_name ?? '' });
}

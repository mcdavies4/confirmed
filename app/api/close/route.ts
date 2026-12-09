import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { tillTotals } from '@/lib/close';
import { naira, todayLagosISODate } from '@/lib/format';
import { pushToUser } from '@/lib/push';

// Close my till for today. Totals are worked out on the server, never sent by the phone.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, m } = auth;

  const body = await request.json().catch(() => ({}));
  const floatKobo = Math.max(0, Math.round((Number(body.float) || 0) * 100));
  const countedKobo = Math.round(Number(body.counted) * 100);
  const note = body.note ? String(body.note).trim().slice(0, 200) : null;
  if (!Number.isFinite(countedKobo) || countedKobo < 0) {
    return NextResponse.json({ error: 'Enter the cash you counted (0 if none)' }, { status: 400 });
  }

  const t = await tillTotals(m.sellerId, user.id, todayLagosISODate());
  const expected = floatKobo + t.cashKobo;
  const diff = countedKobo - expected;

  const { data, error } = await createAdmin()
    .from('closes')
    .insert({
      seller_id: m.sellerId,
      user_id: user.id,
      staff_name: m.displayName,
      business_date: t.date,
      float_kobo: floatKobo,
      transfer_kobo: t.transferKobo,
      transfer_count: t.transferCount,
      cash_kobo: t.cashKobo,
      pos_kobo: t.posKobo,
      expected_cash_kobo: expected,
      counted_cash_kobo: countedKobo,
      difference_kobo: diff,
      note,
    })
    .select('*')
    .single();
  if (error) {
    const msg = error.code === '23505' ? 'You’ve already closed today. Ask the owner to reopen it.' : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  if (m.role === 'cashier') {
    const result = diff === 0 ? 'balanced ✓' : diff < 0 ? `${naira(-diff)} SHORT` : `${naira(diff)} over`;
    await pushToUser(m.sellerId, {
      title: `${m.displayName} closed the till: ${result}`,
      body: `Transfers ${naira(t.transferKobo)} · Cash ${naira(t.cashKobo)} · POS ${naira(t.posKobo)}`,
      url: '/reports',
      tag: `close-${data.id}`,
    }).catch(() => null);
  }

  return NextResponse.json({ close: data });
}

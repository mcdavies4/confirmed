import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { isAdmin } from '@/lib/admin';
import { bachs } from '@/lib/bachs';

// Admin only: send naira from Konfam's own Bachs balance to one shop's connected account.
export async function POST(req: Request) {
  const { user } = await getUser();
  if (!user || !isAdmin(user.email)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const sellerId = String(body.sellerId ?? '');
  const naira = Number(body.amount);
  const key = String(body.key ?? '');
  if (!sellerId || !Number.isFinite(naira) || naira <= 0 || naira > 50_000 || !/^[\w-]{8,64}$/.test(key)) {
    return NextResponse.json({ error: 'Pick a shop and an amount between ₦1 and ₦50,000.' }, { status: 400 });
  }
  const { data: s } = await createAdmin().from('sellers').select('business_name, bachs_account_id').eq('id', sellerId).maybeSingle();
  if (!s?.bachs_account_id) return NextResponse.json({ error: 'That shop has no Bachs account.' }, { status: 400 });

  try {
    const t = await bachs<any>('/v1/transfers', {
      body: {
        destination: s.bachs_account_id,
        amount: naira.toFixed(2),
        currency: 'NGN',
        description: String(body.note || 'Sent back by Konfam').slice(0, 120),
        metadata: { by: user.email ?? '', shop: s.business_name },
      },
      idempotencyKey: `admin-transfer-${key}`,
    });
    console.info('[admin transfer]', user.email, s.bachs_account_id, naira, t?.id, t?.status);
    return NextResponse.json({ ok: true, id: t?.id ?? null, status: t?.status ?? 'pending' });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { createAccountLoginLink } from '@/lib/bachs';

export async function POST() {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  const { data: seller } = await createAdmin().from('sellers').select('bachs_account_id').eq('id', auth.m.sellerId).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.json({ error: 'Connect Bachs first.' }, { status: 400 });
  try {
    const link = await createAccountLoginLink(seller.bachs_account_id);
    return NextResponse.json({ url: link.url, expires_at: link.expires_at });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

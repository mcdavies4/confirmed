import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

const MAX_STAFF = 20;

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner can add staff' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? '').trim().slice(0, 40);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Enter a name and a valid email' }, { status: 400 });
  }
  if (email === auth.user.email?.toLowerCase()) {
    return NextResponse.json({ error: "That's your own email. Use the cashier's email." }, { status: 400 });
  }

  const admin = createAdmin();
  const { count } = await admin
    .from('staff')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', auth.m.sellerId);
  if ((count ?? 0) >= MAX_STAFF) return NextResponse.json({ error: `Limit of ${MAX_STAFF} staff` }, { status: 400 });

  const { data: isOwner } = await admin.from('sellers').select('id').eq('id', auth.user.id).maybeSingle();
  if (!isOwner) return NextResponse.json({ error: 'Only the owner can add staff' }, { status: 403 });

  const { data, error } = await admin
    .from('staff')
    .insert({ seller_id: auth.m.sellerId, name, email })
    .select('id, name, email, active, user_id, invited_at, joined_at')
    .single();
  if (error) {
    const msg = error.code === '23505' ? 'That email is already on your staff list' : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ staff: data });
}

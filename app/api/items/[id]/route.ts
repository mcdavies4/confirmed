import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner can edit items' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const update: { name?: string; price_kobo?: number; active?: boolean } = {};
  if (typeof body.name === 'string' && body.name.trim()) update.name = body.name.trim().slice(0, 40);
  if (body.price !== undefined) {
    const k = Math.round(Number(body.price) * 100);
    if (!Number.isFinite(k) || k < 10000) return NextResponse.json({ error: 'Price must be at least ₦100' }, { status: 400 });
    update.price_kobo = k;
  }
  if (typeof body.active === 'boolean') update.active = body.active;
  if (!Object.keys(update).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  const { data, error } = await createAdmin()
    .from('items')
    .update(update)
    .eq('id', id)
    .eq('seller_id', auth.m.sellerId)
    .select('id, name, price_kobo, active, sort')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ item: data });
}

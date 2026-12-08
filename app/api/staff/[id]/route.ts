import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

// Owner turns a cashier's access on/off, or renames them.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner can change staff' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const update: { active?: boolean; name?: string } = {};
  if (typeof body.active === 'boolean') update.active = body.active;
  if (typeof body.name === 'string' && body.name.trim()) update.name = body.name.trim().slice(0, 40);
  if (!Object.keys(update).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  const { data, error } = await createAdmin()
    .from('staff')
    .update(update)
    .eq('id', id)
    .eq('seller_id', auth.m.sellerId)
    .select('id, name, email, active, user_id, invited_at, joined_at')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ staff: data });
}

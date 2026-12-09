import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

// Owner reopens a till close so it can be redone.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Only the owner can reopen a till' }, { status: 403 });

  await createAdmin().from('closes').delete().eq('id', id).eq('seller_id', auth.m.sellerId);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data: visible } = await auth.supabase.from('bills').select('id').eq('id', id).maybeSingle();
  if (!visible) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await createAdmin().from('bills').update({ status: 'cancelled' }).eq('id', id).eq('status', 'open');
  return NextResponse.json({ ok: true });
}

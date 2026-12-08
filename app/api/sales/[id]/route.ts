import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const { data: sale } = await supabase.from('sales').select('*').eq('id', id).maybeSingle();
  if (!sale) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Lazily expire. Grace of 2 minutes so a transfer that is mid-flight still gets confirmed.
  if (sale.status === 'pending' && sale.expires_at && Date.parse(sale.expires_at) + 120_000 < Date.now()) {
    await createAdmin().from('sales').update({ status: 'expired' }).eq('id', id).eq('status', 'pending');
    sale.status = 'expired';
  }

  return NextResponse.json({ sale }, { headers: { 'Cache-Control': 'no-store' } });
}

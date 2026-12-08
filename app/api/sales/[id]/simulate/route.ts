import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { allowSimulate } from '@/lib/env';
import { notifySalePaid } from '@/lib/notify';

// Demo only: marks a sale paid without money moving. Disabled unless ALLOW_SIMULATE=true.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!allowSimulate()) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  // RLS: owner or the cashier who created it
  const { data: sale } = await supabase.from('sales').select('id, amount_kobo, status').eq('id', id).maybeSingle();
  if (!sale) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (sale.status !== 'pending') return NextResponse.json({ ok: true });

  await createAdmin()
    .from('sales')
    .update({
      status: 'paid',
      paid_amount_kobo: sale.amount_kobo,
      payer_name: 'CHIDI OKAFOR',
      payer_bank: 'Test Bank',
      paid_at: new Date().toISOString(),
    })
    .eq('id', id);

  await notifySalePaid(id);
  return NextResponse.json({ ok: true });
}

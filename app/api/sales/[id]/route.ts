import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { settleSale } from '@/lib/settle';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const { data: sale } = await supabase.from('sales').select('*').eq('id', id).maybeSingle();
  if (!sale) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (sale.status === 'pending') {
    // 2-minute grace so a transfer already in flight still counts.
    const pastExpiry = !!sale.expires_at && Date.parse(sale.expires_at) + 120_000 < Date.now();
    const askPaystack = new URL(request.url).searchParams.get('verify') === '1';

    // Fallback if the webhook is late or lost: ask Paystack directly (throttled by the client),
    // and always once more before declaring a sale expired.
    if (askPaystack || pastExpiry) {
      try {
        const result = await settleSale(sale, null, { poll: !pastExpiry });
        if (result !== 'pending') {
          const { data: fresh } = await supabase.from('sales').select('*').eq('id', id).maybeSingle();
          return NextResponse.json({ sale: fresh ?? sale }, { headers: { 'Cache-Control': 'no-store' } });
        }
      } catch {
        // Paystack unreachable — keep waiting, don't expire on a network error.
        return NextResponse.json({ sale }, { headers: { 'Cache-Control': 'no-store' } });
      }
    }

    if (pastExpiry) {
      await createAdmin().from('sales').update({ status: 'expired' }).eq('id', id).eq('status', 'pending');
      sale.status = 'expired';
    }
  }

  return NextResponse.json({ sale }, { headers: { 'Cache-Control': 'no-store' } });
}

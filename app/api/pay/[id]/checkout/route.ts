import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';

// Returns the Bachs-hosted checkout created with the sale. The checkout is never recreated here.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data: sale } = await createAdmin().from('sales').select('status, alt_checkout_url, expires_at').eq('id', id).maybeSingle();
  if (!sale) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (sale.status === 'paid') return NextResponse.json({ error: 'This payment is already complete' }, { status: 400 });
  if (sale.status !== 'pending' || (sale.expires_at && Date.parse(sale.expires_at) < Date.now())) return NextResponse.json({ error: 'This payment has expired. Ask the cashier for a new one.' }, { status: 400 });
  if (!sale.alt_checkout_url) return NextResponse.json({ error: 'Secure checkout is not available for this sale.' }, { status: 409 });
  return NextResponse.json({ url: sale.alt_checkout_url });
}

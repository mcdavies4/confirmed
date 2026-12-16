import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { settleSale } from '@/lib/settle';

// Public status for the buyer's link. Returns status only. ?verify=1 asks Paystack (after returning from checkout).
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const admin = createAdmin();
  const { data } = await admin.from('sales').select('id, status, reference, amount_kobo').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let status = data.status;
  if (status === 'pending' && new URL(request.url).searchParams.get('verify') === '1') {
    status = await settleSale({ id: data.id, reference: data.reference, amount_kobo: data.amount_kobo }, null, { poll: true }).catch(() => status);
  }
  return NextResponse.json({ status }, { headers: { 'Cache-Control': 'no-store' } });
}

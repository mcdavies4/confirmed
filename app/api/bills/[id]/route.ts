import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { completeBillIfPaid } from '@/lib/bills';
import { settleSale } from '@/lib/settle';

// Staff view of a bill. ?verify=1 asks Paystack about pending parts (webhook fallback).
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  // RLS: owner sees all bills, cashier only their own
  const { data: visible } = await auth.supabase.from('bills').select('id').eq('id', id).maybeSingle();
  if (!visible) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let s = await completeBillIfPaid(id);
  if (s && new URL(request.url).searchParams.get('verify') === '1') {
    const pending = s.parts.filter((p) => p.status === 'pending').slice(0, 5);
    if (pending.length) {
      await Promise.all(pending.map((p) => settleSale({ id: p.id, reference: p.reference, amount_kobo: p.amount_kobo }, null, { poll: true }).catch(() => null)));
      s = await completeBillIfPaid(id);
    }
  }
  return NextResponse.json({ summary: s }, { headers: { 'Cache-Control': 'no-store' } });
}

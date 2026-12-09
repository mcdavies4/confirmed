import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';
import { billSummary, MAX_PARTS } from '@/lib/bills';
import { createSaleCharge } from '@/lib/createSale';

// Cashier adds a payer on the till phone.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data: visible } = await auth.supabase.from('bills').select('id').eq('id', id).maybeSingle();
  if (!visible) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const s = await billSummary(id);
  if (!s || s.bill.status !== 'open') return NextResponse.json({ error: 'This bill is closed' }, { status: 400 });
  if (s.parts.length >= MAX_PARTS) return NextResponse.json({ error: `Max ${MAX_PARTS} payers per bill` }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const amountKobo = Math.round(Number(body.amount) * 100);
  if (!Number.isFinite(amountKobo) || amountKobo < 10000) {
    return NextResponse.json({ error: 'Minimum share is ₦100' }, { status: 400 });
  }
  if (amountKobo > s.openKobo) {
    return NextResponse.json(
      { error: s.openKobo ? `Only ₦${(s.openKobo / 100).toLocaleString('en-NG')} is left to assign` : 'Nothing left to assign — wait for pending payers' },
      { status: 400 }
    );
  }

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('id, business_name, bachs_account_id, bachs_bank_transfer_status, bachs_payouts_status, bachs_card_status')
    .eq('id', s.bill.seller_id)
    .maybeSingle();
  if (!seller) return NextResponse.json({ error: 'Business not found' }, { status: 400 });

  try {
    const sale = await createSaleCharge({
      seller,
      amountKobo,
      note: `Split bill${s.bill.note ? ` · ${s.bill.note}` : ''}`.slice(0, 80),
      createdBy: s.bill.created_by,
      createdByName: s.bill.created_by_name,
      billId: id,
    });
    return NextResponse.json({ part: sale });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

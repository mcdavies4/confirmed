import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { billSummary, completeBillIfPaid, MAX_PARTS } from '@/lib/bills';
import { createSaleCharge, SELLER_CHARGE_COLS } from '@/lib/createSale';
import { settleSale } from '@/lib/settle';

const UUID = /^[0-9a-f-]{36}$/i;

function publicView(s: NonNullable<Awaited<ReturnType<typeof billSummary>>>) {
  return {
    total_kobo: s.bill.total_kobo,
    status: s.stale && s.bill.status === 'open' ? 'closed' : s.bill.status,
    note: s.bill.note,
    paidKobo: s.paidKobo,
    pendingKobo: s.pendingKobo,
    remainingKobo: s.remainingKobo,
    openKobo: s.openKobo,
    payers: s.parts.filter((p) => p.status === 'paid').length,
  };
}

// Public: anyone at the table who scanned the QR. ?part=<saleId>&verify=1 checks their own share.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const url = new URL(request.url);
  const partId = url.searchParams.get('part');

  let s = await completeBillIfPaid(id);
  if (!s) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let part: { status: string } | null = null;
  if (partId && UUID.test(partId)) {
    const p = s.parts.find((x) => x.id === partId);
    if (p) {
      if (p.status === 'pending' && url.searchParams.get('verify') === '1') {
        await settleSale({ id: p.id, reference: p.reference, amount_kobo: p.amount_kobo }, null, { poll: true }).catch(() => null);
        s = (await completeBillIfPaid(id)) ?? s;
      }
      const fresh = s.parts.find((x) => x.id === partId);
      part = { status: fresh?.status ?? p.status };
    }
  }

  return NextResponse.json({ bill: publicView(s), part }, { headers: { 'Cache-Control': 'no-store' } });
}

// Public: "Pay my share" — creates a one-time account for this person's amount.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const s = await billSummary(id);
  if (!s) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (s.bill.status !== 'open' || s.stale) return NextResponse.json({ error: 'This bill is closed' }, { status: 400 });
  if (s.parts.length >= MAX_PARTS) return NextResponse.json({ error: 'Too many payers on this bill — ask the cashier' }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const amountKobo = Math.round(Number(body.amount) * 100);
  if (!Number.isFinite(amountKobo) || amountKobo < 10000) {
    return NextResponse.json({ error: 'Minimum share is ₦100' }, { status: 400 });
  }
  if (amountKobo > s.openKobo) {
    return NextResponse.json(
      {
        error: s.openKobo
          ? `Only ₦${(s.openKobo / 100).toLocaleString('en-NG')} is left to pay`
          : 'Everyone’s share is being paid — wait a moment and refresh',
      },
      { status: 400 }
    );
  }

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select(SELLER_CHARGE_COLS)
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
    return NextResponse.json({
      part: {
        id: sale.id,
        amount_kobo: sale.amount_kobo,
        pay_bank: sale.pay_bank,
        pay_account_number: sale.pay_account_number,
        pay_account_name: sale.pay_account_name,
        pay_amount_kobo: sale.pay_amount_kobo ?? null,
        checkout_url: sale.checkout_url ?? null,
        expires_at: sale.expires_at,
        status: sale.status,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

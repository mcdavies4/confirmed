import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { counterFromRequest } from '@/lib/counter';
import { completeBillIfPaid } from '@/lib/bills';
import { settleSale } from '@/lib/settle';
import { asVoice } from '@/lib/voice';

const PAID_SHOW_MS = 30_000; // keep the green screen up for 30s
const NO_STORE = { 'Cache-Control': 'no-store' };

// Public to paired counter devices only (x-counter-token). Returns only what the customer may see.
export async function GET(request: Request) {
  const counter = await counterFromRequest(request);
  if (!counter) return NextResponse.json({ error: 'Not paired' }, { status: 401, headers: NO_STORE });

  const admin = createAdmin();
  const verify = new URL(request.url).searchParams.get('verify') === '1';

  if (!counter.last_seen || Date.now() - Date.parse(counter.last_seen) > 60_000) {
    await admin.from('counters').update({ last_seen: new Date().toISOString() }).eq('id', counter.id);
  }

  const { data: seller } = await admin
    .from('sellers')
    .select('business_name, shop_code, account_name, voice_lang')
    .eq('id', counter.seller_id)
    .maybeSingle();
  const shop = {
    counter: counter.name,
    business: seller?.business_name ?? '',
    code: seller?.shop_code ?? '',
    settleName: seller?.account_name ?? '',
    voice: asVoice(seller?.voice_lang),
  };

  let view: Record<string, unknown> = { type: 'idle' };
  let poll = 8000;

  if (counter.current_sale_id) {
    let { data: sale } = await admin
      .from('sales')
      .select('id, reference, status, amount_kobo, paid_amount_kobo, pay_amount_kobo, pay_bank, pay_account_number, pay_account_name, expires_at, note, items, payer_name, payer_bank, paid_at')
      .eq('id', counter.current_sale_id)
      .eq('seller_id', counter.seller_id)
      .maybeSingle();

    if (sale?.status === 'pending' && verify) {
      await settleSale({ id: sale.id, reference: sale.reference, amount_kobo: sale.amount_kobo }, null, { poll: true }).catch(() => null);
      ({ data: sale } = await admin
        .from('sales')
        .select('id, reference, status, amount_kobo, paid_amount_kobo, pay_amount_kobo, pay_bank, pay_account_number, pay_account_name, expires_at, note, items, payer_name, payer_bank, paid_at')
        .eq('id', counter.current_sale_id)
        .maybeSingle());
    }

    if (sale) {
      const live = sale.status === 'pending' && (!sale.expires_at || Date.parse(sale.expires_at) > Date.now());
      if (live) {
        view = {
          type: 'sale',
          id: sale.id,
          amount_kobo: sale.amount_kobo,
          pay_bank: sale.pay_bank,
          pay_account_number: sale.pay_account_number,
          pay_account_name: sale.pay_account_name,
          pay_amount_kobo: sale.pay_amount_kobo ?? null,
          expires_at: sale.expires_at,
          note: sale.note,
          items: sale.items,
        };
        poll = 2500;
      } else if (sale.status === 'paid' && sale.paid_at && Date.now() - Date.parse(sale.paid_at) < PAID_SHOW_MS) {
        view = {
          type: 'paid',
          id: sale.id,
          amount_kobo: sale.paid_amount_kobo ?? sale.amount_kobo,
          payer_name: sale.payer_name,
          payer_bank: sale.payer_bank,
        };
        poll = 4000;
      } else if (sale.status === 'failed' && counter.current_set_at && Date.now() - Date.parse(counter.current_set_at) < 10 * 60_000) {
        view = { type: 'rejected', amount_kobo: sale.amount_kobo };
        poll = 4000;
      }
    }
  } else if (counter.current_bill_id) {
    const s = await completeBillIfPaid(counter.current_bill_id);
    if (s && s.bill.seller_id === counter.seller_id) {
      if (s.bill.status === 'open' && !s.stale) {
        view = {
          type: 'bill',
          id: s.bill.id,
          total_kobo: s.bill.total_kobo,
          paid_kobo: s.paidKobo,
          pending_kobo: s.pendingKobo,
          remaining_kobo: s.remainingKobo,
          payers: s.parts.filter((p) => p.status === 'paid').length,
          last_paid: s.parts.filter((p) => p.status === 'paid').at(-1)?.id ?? null,
          note: s.bill.note,
        };
        poll = 2500;
        if (verify) {
          const pending = s.parts.filter((p) => p.status === 'pending').slice(0, 5);
          await Promise.all(pending.map((p) => settleSale({ id: p.id, reference: p.reference, amount_kobo: p.amount_kobo }).catch(() => null)));
        }
      } else if (s.bill.status === 'paid' && s.bill.paid_at && Date.now() - Date.parse(s.bill.paid_at) < PAID_SHOW_MS) {
        view = { type: 'bill_paid', id: s.bill.id, total_kobo: s.bill.total_kobo };
        poll = 4000;
      }
    }
  }

  return NextResponse.json({ shop, view, poll }, { headers: NO_STORE });
}

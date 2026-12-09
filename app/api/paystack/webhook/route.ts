import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { settleSale } from '@/lib/settle';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

function validSignature(raw: string, signature: string) {
  const hash = crypto.createHmac('sha512', env('PAYSTACK_SECRET_KEY')).update(raw).digest('hex');
  const a = Buffer.from(hash);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

type PaystackEvent = {
  event: string;
  data?: { reference?: string; transaction_reference?: string; transaction?: { reference?: string } };
};

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get('x-paystack-signature') ?? '';
  if (!validSignature(raw, signature)) {
    return NextResponse.json({ error: 'Bad signature' }, { status: 401 });
  }

  const event = JSON.parse(raw) as PaystackEvent;
  const reference =
    event.data?.reference ?? event.data?.transaction?.reference ?? event.data?.transaction_reference ?? null;
  if (!reference) return NextResponse.json({ ok: true });

  const admin = createAdmin();
  const { data: sale } = await admin
    .from('sales')
    .select('id, reference, amount_kobo, status')
    .or(`reference.eq.${reference},alt_reference.eq.${reference}`)
    .maybeSingle();
  if (!sale || sale.status === 'paid') return NextResponse.json({ ok: true });

  if (event.event === 'charge.success') {
    // Never trust the webhook body alone — settleSale re-verifies with Paystack.
    await settleSale(sale);
  } else if (event.event === 'bank.transfer.rejected' && reference === sale.reference) {
    // Paystack: the customer sent a wrong amount, or the transfer was rejected by fraud checks.
    await admin.from('sales').update({ status: 'failed' }).eq('id', sale.id).eq('status', 'pending');
  }

  return NextResponse.json({ ok: true });
}

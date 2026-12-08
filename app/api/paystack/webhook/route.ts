import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { verifyTransaction } from '@/lib/paystack';
import { env } from '@/lib/env';
import { notifySalePaid } from '@/lib/notify';

export const runtime = 'nodejs';

function validSignature(raw: string, signature: string) {
  const hash = crypto.createHmac('sha512', env('PAYSTACK_SECRET_KEY')).update(raw).digest('hex');
  const a = Buffer.from(hash);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get('x-paystack-signature') ?? '';
  if (!validSignature(raw, signature)) {
    return NextResponse.json({ error: 'Bad signature' }, { status: 401 });
  }

  const event = JSON.parse(raw) as { event: string; data?: { reference?: string } };
  if (event.event !== 'charge.success' || !event.data?.reference) {
    return NextResponse.json({ ok: true });
  }

  const reference = event.data.reference;
  const admin = createAdmin();
  const { data: sale } = await admin
    .from('sales')
    .select('id, amount_kobo, status')
    .eq('reference', reference)
    .maybeSingle();

  if (!sale || sale.status === 'paid') return NextResponse.json({ ok: true });

  // Never trust the webhook body alone — confirm with Paystack directly.
  const tx = await verifyTransaction(reference);
  const success = tx.status === 'success' && tx.amount >= sale.amount_kobo;
  const auth = tx.authorization ?? {};

  await admin
    .from('sales')
    .update({
      status: success ? 'paid' : 'failed',
      paid_amount_kobo: tx.amount,
      payer_name: auth.sender_name || auth.account_name || null,
      payer_bank: auth.sender_bank || auth.bank || null,
      paid_at: tx.paid_at ?? new Date().toISOString(),
    })
    .eq('id', sale.id)
    .neq('status', 'paid');

  if (success) await notifySalePaid(sale.id);
  return NextResponse.json({ ok: true });
}

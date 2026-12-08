import { apiMember } from '@/lib/membership';
import { lagosDayRange, timeLagos } from '@/lib/format';

function cell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return new Response(auth.error, { status: auth.status });
  if (auth.m.role !== 'owner') return new Response('Owner only', { status: 403 });

  const { date, start, end } = lagosDayRange(new URL(request.url).searchParams.get('date') ?? '');
  const { data } = await auth.supabase
    .from('sales')
    .select('created_at, created_by_name, amount_kobo, paid_amount_kobo, status, payer_name, payer_bank, note, reference')
    .eq('seller_id', auth.m.sellerId)
    .gte('created_at', start)
    .lt('created_at', end)
    .order('created_at');

  const rows = [
    ['Time', 'Cashier', 'Amount (NGN)', 'Paid (NGN)', 'Status', 'Payer', 'Payer bank', 'Note', 'Reference'],
    ...(data ?? []).map((s) => [
      timeLagos(s.created_at),
      s.created_by_name ?? 'Owner',
      (s.amount_kobo / 100).toFixed(2),
      s.paid_amount_kobo ? (s.paid_amount_kobo / 100).toFixed(2) : '',
      s.status,
      s.payer_name,
      s.payer_bank,
      s.note,
      s.reference,
    ]),
  ];
  const csv = rows.map((r) => r.map(cell).join(',')).join('\n');

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="confirmed-${date}.csv"`,
    },
  });
}

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { createAdmin } from '@/lib/supabase/admin';
import { naira, shortName } from '@/lib/format';
import PrintButton from '@/components/PrintButton';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Payment receipt — Confirmed', robots: { index: false } };

type Snap = { name: string; qty: number; price_kobo: number };

// Public receipt for a confirmed transfer. Opened from the QR on the green screen or a shared link.
export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data: sale } = await createAdmin()
    .from('sales')
    .select('status, amount_kobo, paid_amount_kobo, payer_name, payer_bank, paid_at, reference, note, items, bill_id, paid_channel, provider, sellers(business_name, shop_code)')
    .eq('id', id)
    .maybeSingle();
  if (!sale) notFound();

  const seller = sale.sellers as unknown as { business_name: string; shop_code: string | null } | null;

  if (sale.status !== 'paid') {
    return (
      <main className="wrap stack">
        <div className="brand"><span className="dot" /> Confirmed</div>
        <div className="error">No receipt — this payment has not been confirmed.</div>
      </main>
    );
  }

  const items = (Array.isArray(sale.items) ? sale.items : []) as Snap[];
  const paidAt = sale.paid_at
    ? new Date(sale.paid_at).toLocaleString('en-NG', {
        timeZone: 'Africa/Lagos',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <main className="receipt-page">
      <div className="receipt">
        <div className="r-head">
          <div className="r-brand">✓ Confirmed</div>
          <div className="r-verified">Payment verified by {sale.provider === 'bachs' ? 'Bachs' : 'Paystack'}</div>
        </div>
        <div className="r-biz">{seller?.business_name}</div>
        <div className="r-muted">Shop code {seller?.shop_code}</div>

        <div className="r-amount">{naira(sale.paid_amount_kobo ?? sale.amount_kobo)}</div>
        <div className="r-muted">
          {sale.bill_id ? 'Share of a split bill · ' : ''}
          {({ card: 'Card', ussd: 'USSD', bank: 'Bank app', bank_transfer: 'Bank transfer', dedicated_nuban: 'Bank transfer' } as Record<string, string>)[sale.paid_channel ?? ''] ?? 'Bank transfer'}
          {' '}· {paidAt} (Lagos)
        </div>

        {items.length > 0 && (
          <table className="r-table">
            <tbody>
              {items.map((i, n) => (
                <tr key={n}>
                  <td>{i.qty}× {i.name}</td>
                  <td className="r-num">{naira(i.qty * i.price_kobo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <table className="r-table">
          <tbody>
            {sale.payer_name && (<tr><td>Paid by</td><td className="r-num">{shortName(sale.payer_name)}</td></tr>)}
            {sale.payer_bank && (<tr><td>From bank</td><td className="r-num">{sale.payer_bank}</td></tr>)}
            {!items.length && sale.note && (<tr><td>For</td><td className="r-num">{sale.note}</td></tr>)}
            <tr><td>Reference</td><td className="r-num r-mono">{sale.reference}</td></tr>
          </tbody>
        </table>

        <div className="r-foot">
          This receipt is only shown for payments that reached the seller&rsquo;s {sale.provider === 'bachs' ? 'Bachs' : 'Paystack'} account.
          A screenshot can&rsquo;t create one.
        </div>
      </div>
      <div className="no-print center" style={{ padding: 16 }}>
        <PrintButton label="Save / print receipt" />
      </div>
    </main>
  );
}

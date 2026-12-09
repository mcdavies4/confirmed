import { notFound } from 'next/navigation';
import { createAdmin } from '@/lib/supabase/admin';
import { naira } from '@/lib/format';
import PayStatus from '@/components/PayStatus';
import PayAnotherWay from '@/components/PayAnotherWay';

export const dynamic = 'force-dynamic';

export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ checkout_id?: string; done?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const returned = !!query.checkout_id || !!query.done;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: sale } = await createAdmin().from('sales')
    .select('status, amount_kobo, expires_at, note, alt_checkout_url, sellers(business_name, shop_code)')
    .eq('id', id).maybeSingle();
  if (!sale) notFound();
  const seller = sale.sellers as unknown as { business_name: string; shop_code: string | null } | null;
  return <main className="wrap stack">
    <div className="brand"><span className="dot" /> Confirmed</div>
    <div className="card pay-box">
      <div className="muted small">Pay {seller?.business_name ?? 'seller'}</div>
      <div className="pay-amount">{naira(sale.amount_kobo)}</div>
      <div className="muted small" style={{ marginTop: 14 }}>Secure Bachs checkout</div>
      <div className="bank">Bachs</div>
      <div className="muted">Open the checkout to see the available payment methods and, for bank transfer, the unique account details for this payment.</div>
      {sale.note && <div className="small muted" style={{ marginTop: 10 }}>For: {sale.note}</div>}
    </div>
    {sale.status === 'pending' && sale.alt_checkout_url && <PayAnotherWay saleId={id} />}
    <div className="shop-strip"><div><div className="small muted">Shop code</div><div className="shop-code">{seller?.shop_code}</div></div><div style={{ textAlign: 'right' }}><div className="small muted">Payment status</div><div style={{ fontWeight: 800 }}>Verified by Bachs</div></div></div>
    <PayStatus id={id} initial={sale.status} returned={returned} />
    <p className="small muted center">Only the merchant&rsquo;s Confirmed screen turns green after Bachs confirms the payment. Do not rely on screenshots or SMS messages.</p>
  </main>;
}

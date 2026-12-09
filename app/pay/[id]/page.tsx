import { notFound } from 'next/navigation';
import { createAdmin } from '@/lib/supabase/admin';
import { naira } from '@/lib/format';
import PayStatus from '@/components/PayStatus';
import CopyButton from '@/components/CopyButton';
import PayAnotherWay from '@/components/PayAnotherWay';

export const dynamic = 'force-dynamic';

// Public page a seller can send to a buyer (e.g. Instagram / online orders).
export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string }>;
}) {
  const { id } = await params;
  const returned = !!(await searchParams).done;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data: sale } = await createAdmin()
    .from('sales')
    .select('status, amount_kobo, pay_bank, pay_account_number, pay_account_name, expires_at, note, sellers(business_name, shop_code, account_name)')
    .eq('id', id)
    .maybeSingle();
  if (!sale) notFound();

  const seller = sale.sellers as unknown as { business_name: string; shop_code: string | null; account_name: string } | null;

  return (
    <main className="wrap stack">
      <div className="brand"><span className="dot" /> Confirmed</div>
      <div className="card pay-box">
        <div className="muted small">Pay {seller?.business_name ?? 'seller'}</div>
        <div className="pay-amount">{naira(sale.amount_kobo)}</div>
        <div className="muted small" style={{ marginTop: 14 }}>Transfer exactly this amount to</div>
        <div className="bank">{sale.pay_bank}</div>
        <div className="acct">{sale.pay_account_number?.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}</div>
        <div className="muted">{sale.pay_account_name}</div>
        {sale.note && <div className="small muted" style={{ marginTop: 10 }}>For: {sale.note}</div>}
      </div>
      {sale.status === 'pending' && sale.pay_account_number && <CopyButton text={sale.pay_account_number} />}
      <div className="shop-strip">
        <div>
          <div className="small muted">Shop code</div>
          <div className="shop-code">{seller?.shop_code}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="small muted">Settles to</div>
          <div style={{ fontWeight: 800 }}>{seller?.account_name}</div>
        </div>
      </div>
      <PayStatus id={id} initial={sale.status} returned={returned} />
      {sale.status === 'pending' && !returned && <PayAnotherWay saleId={id} />}
      <p className="small muted center">
        This account number is for this payment only. Prefer card or USSD? Use the button above — it goes to the same
        shop. The seller is notified automatically once payment arrives.
      </p>
    </main>
  );
}

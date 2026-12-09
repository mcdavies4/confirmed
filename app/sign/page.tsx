import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import PrintButton from '@/components/PrintButton';

export const dynamic = 'force-dynamic';

// Printable counter sign. A5/A4 friendly, black on white for cheap printing.
export default async function CounterSign() {
  const { m } = await requireOwner();
  const { data: s } = await createAdmin()
    .from('sellers')
    .select('business_name, shop_code, account_name')
    .eq('id', m.sellerId)
    .maybeSingle();

  return (
    <main className="sign-page">
      <div className="no-print wrap row" style={{ paddingBottom: 0 }}>
        <a href="/dashboard" className="btn ghost small">← Back</a>
        <PrintButton />
      </div>
      <div className="sign">
        <div className="sign-brand">✓ Confirmed payments only</div>
        <div className="sign-biz">{s?.business_name}</div>
        <div className="sign-label">Our shop code</div>
        <div className="sign-code">{s?.shop_code}</div>
        <ol className="sign-steps">
          <li>Before you pay, check this code is on the cashier&rsquo;s screen.</li>
          <li>Money must go to <b>{s?.account_name}</b>.</li>
          <li>Wait for the screen to turn <b>green</b> and speak.</li>
        </ol>
        <div className="sign-warn">Different code or name? Don&rsquo;t pay — ask for the manager.</div>
      </div>
    </main>
  );
}

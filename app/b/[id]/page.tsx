import { notFound } from 'next/navigation';
import { createAdmin } from '@/lib/supabase/admin';
import { completeBillIfPaid } from '@/lib/bills';
import PublicBill from '@/components/PublicBill';

export const dynamic = 'force-dynamic';

// Public split-bill page. Opened by scanning the QR on the cashier's screen.
export default async function PublicBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const s = await completeBillIfPaid(id);
  if (!s) notFound();

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('business_name, shop_code, account_name')
    .eq('id', s.bill.seller_id)
    .maybeSingle();

  return (
    <PublicBill
      billId={id}
      business={seller?.business_name ?? 'Pay your share'}
      shopCode={seller?.shop_code ?? ''}
      settleName={seller?.account_name ?? ''}
      initial={{
        total_kobo: s.bill.total_kobo,
        status: s.stale && s.bill.status === 'open' ? 'closed' : s.bill.status,
        note: s.bill.note,
        paidKobo: s.paidKobo,
        pendingKobo: s.pendingKobo,
        remainingKobo: s.remainingKobo,
        openKobo: s.openKobo,
        payers: s.parts.filter((p) => p.status === 'paid').length,
      }}
    />
  );
}

import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { allowSimulate } from '@/lib/env';
import { completeBillIfPaid } from '@/lib/bills';
import BillScreen from '@/components/BillScreen';
import { asVoice } from '@/lib/voice';

export const dynamic = 'force-dynamic';

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireMember();

  // RLS: owner sees all of the business's bills, cashier only their own
  const { data: visible } = await supabase.from('bills').select('id').eq('id', id).maybeSingle();
  if (!visible) notFound();

  const summary = await completeBillIfPaid(id);
  if (!summary) notFound();

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('business_name, shop_code, account_name, bank_name, account_number, voice_lang')
    .eq('id', summary.bill.seller_id)
    .maybeSingle();

  return (
    <BillScreen
      initial={summary}
      allowSimulate={allowSimulate()}
      voice={asVoice(seller?.voice_lang)}
      shop={{
        businessName: seller?.business_name ?? '',
        code: seller?.shop_code ?? '',
        settleName: seller?.account_name ?? '',
        settleBank: seller?.bank_name ?? '',
        last4: seller?.account_number?.slice(-4) ?? '',
      }}
    />
  );
}

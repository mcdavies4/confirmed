import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { allowSimulate } from '@/lib/env';
import type { Sale } from '@/lib/format';
import SaleScreen from '@/components/SaleScreen';
import { createAdmin } from '@/lib/supabase/admin';
import { asVoice } from '@/lib/voice';

export const dynamic = 'force-dynamic';

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const { data: sale } = await supabase.from('sales').select('*').eq('id', id).maybeSingle();
  if (!sale) notFound();

  const { data: seller } = await createAdmin()
    .from('sellers')
    .select('business_name, shop_code, account_name, bank_name, account_number, voice_lang')
    .eq('id', sale.seller_id)
    .maybeSingle();
  const shop = {
    businessName: seller?.business_name ?? '',
    code: seller?.shop_code ?? '',
    settleName: seller?.account_name ?? '',
    settleBank: seller?.bank_name ?? '',
    last4: seller?.account_number?.slice(-4) ?? '',
  };

  return <SaleScreen initial={sale as Sale} shop={shop} allowSimulate={allowSimulate()} voice={asVoice(seller?.voice_lang)} />;
}

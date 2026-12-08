import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { allowSimulate } from '@/lib/env';
import type { Sale } from '@/lib/format';
import SaleScreen from '@/components/SaleScreen';

export const dynamic = 'force-dynamic';

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const { data: sale } = await supabase.from('sales').select('*').eq('id', id).maybeSingle();
  if (!sale) notFound();

  return <SaleScreen initial={sale as Sale} allowSimulate={allowSimulate()} />;
}

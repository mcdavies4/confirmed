import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import ItemsManager from '@/components/ItemsManager';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';

export const dynamic = 'force-dynamic';

export default async function ItemsPage() {
  const { m } = await requireOwner();
  const { data } = await createAdmin()
    .from('items')
    .select('id, name, price_kobo, active, sort')
    .eq('seller_id', m.sellerId)
    .order('sort')
    .order('created_at');

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/items" />
      <ItemsManager initial={data ?? []} />
    </main>
  );
}

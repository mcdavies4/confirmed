import { createAdmin } from '@/lib/supabase/admin';

export type Item = { id: string; name: string; price_kobo: number; active: boolean; sort: number };
export type CartLine = { id: string; qty: number };
export type ItemSnap = { id: string; name: string; price_kobo: number; qty: number };

export async function activeItems(sellerId: string): Promise<Item[]> {
  const { data } = await createAdmin()
    .from('items')
    .select('id, name, price_kobo, active, sort')
    .eq('seller_id', sellerId)
    .eq('active', true)
    .order('sort')
    .order('name');
  return (data ?? []) as Item[];
}

/** Prices a cart from the database (never trust client prices). */
export async function priceCart(sellerId: string, cart: unknown) {
  if (!Array.isArray(cart) || cart.length === 0) return null;
  const lines = (cart as CartLine[])
    .filter((l) => l && typeof l.id === 'string')
    .map((l) => ({ id: l.id, qty: Math.max(1, Math.min(99, Math.floor(Number(l.qty) || 1))) }))
    .slice(0, 50);
  if (!lines.length) return null;

  const { data } = await createAdmin()
    .from('items')
    .select('id, name, price_kobo')
    .eq('seller_id', sellerId)
    .eq('active', true)
    .in('id', lines.map((l) => l.id));
  const byId = new Map((data ?? []).map((i) => [i.id, i]));

  const items: ItemSnap[] = [];
  for (const l of lines) {
    const it = byId.get(l.id);
    if (!it) throw new Error('An item in this sale is no longer available. Refresh and try again.');
    items.push({ id: it.id, name: it.name, price_kobo: it.price_kobo, qty: l.qty });
  }
  const amountKobo = items.reduce((t, i) => t + i.price_kobo * i.qty, 0);
  const note = items.map((i) => `${i.qty}× ${i.name}`).join(', ').slice(0, 80);
  return { amountKobo, items, note };
}

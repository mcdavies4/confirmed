import { createAdmin } from '@/lib/supabase/admin';
import { fetchSubaccount, listSettlements, listSettlementTransactions } from '@/lib/paystack';

const LOOKBACK_DAYS = 21;
const MIN_SYNC_GAP_MS = 2 * 60_000;

/**
 * Pulls this business's Paystack settlements (payouts to its bank) and links each sale to the payout that carried it.
 * Throttled to once every 2 minutes unless forced. Never throws.
 */
export async function syncSettlements(sellerId: string, opts: { force?: boolean } = {}) {
  const admin = createAdmin();
  try {
    const { data: seller } = await admin
      .from('sellers')
      .select('subaccount_code, subaccount_id, settlements_synced_at, provider')
      .eq('id', sellerId)
      .maybeSingle();
    if (!seller) return { ok: false, error: 'Business not found' };
    // Bachs shops: balance and payouts are read live from Bachs on the Money page.
    if (seller.provider === 'bachs' || !seller.subaccount_code) return { ok: true, skipped: true };

    if (!opts.force && seller.settlements_synced_at && Date.now() - Date.parse(seller.settlements_synced_at) < MIN_SYNC_GAP_MS) {
      return { ok: true, skipped: true };
    }

    let subId = seller.subaccount_id as number | null;
    if (!subId) {
      subId = (await fetchSubaccount(seller.subaccount_code)).id;
      await admin.from('sellers').update({ subaccount_id: subId }).eq('id', sellerId);
    }

    const from = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    const list = await listSettlements({ subaccount: subId, from, perPage: 50 });

    const { data: known } = await admin
      .from('settlements')
      .select('id, linked')
      .eq('seller_id', sellerId)
      .in('id', list.length ? list.map((s) => s.id) : [0]);
    const linked = new Set((known ?? []).filter((k) => k.linked).map((k) => Number(k.id)));

    let linkedSales = 0;
    for (const st of list) {
      await admin.from('settlements').upsert(
        {
          id: st.id,
          seller_id: sellerId,
          status: st.status,
          total_amount_kobo: st.total_amount ?? null,
          effective_amount_kobo: st.effective_amount ?? st.total_amount ?? null,
          total_fees_kobo: st.total_fees ?? null,
          settlement_date: st.settlement_date ?? st.createdAt ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      // Link sales once the payout has actually succeeded.
      if (st.status !== 'success' || linked.has(st.id)) continue;
      const refs: string[] = [];
      for (let page = 1; page <= 10; page++) {
        const tx = await listSettlementTransactions(st.id, page, 100);
        refs.push(...tx.map((t) => t.reference).filter(Boolean));
        if (tx.length < 100) break;
      }
      let matched = 0;
      for (let i = 0; i < refs.length; i += 100) {
        const { data } = await admin
          .from('sales')
          .update({ settlement_id: st.id, settled_at: st.settlement_date ?? new Date().toISOString() })
          .eq('seller_id', sellerId)
          .in('reference', refs.slice(i, i + 100))
          .select('id');
        matched += data?.length ?? 0;
        const { data: alt } = await admin
          .from('sales')
          .update({ settlement_id: st.id, settled_at: st.settlement_date ?? new Date().toISOString() })
          .eq('seller_id', sellerId)
          .in('alt_reference', refs.slice(i, i + 100))
          .select('id');
        matched += alt?.length ?? 0;
      }
      linkedSales += matched;
      await admin.from('settlements').update({ linked: true, sales_count: matched }).eq('id', st.id);
    }

    await admin.from('sellers').update({ settlements_synced_at: new Date().toISOString() }).eq('id', sellerId);
    return { ok: true, settlements: list.length, linkedSales };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

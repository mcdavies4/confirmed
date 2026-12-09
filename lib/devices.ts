import { cookies } from 'next/headers';
import { createAdmin } from '@/lib/supabase/admin';
import { pushToUser } from '@/lib/push';
import type { Membership } from '@/lib/membership';

export const DEVICE_COOKIE = 'cf_device';
const BLOCK_DAYS = 30;

export async function getDeviceId(): Promise<string | null> {
  const v = (await cookies()).get(DEVICE_COOKIE)?.value;
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

/** Alert each owner (once per phone) whose cashier phone is now collecting for someone else. */
async function alertOwners(
  deviceId: string,
  others: { seller_id: string; staff_name: string | null }[],
  reason: 'other_business_sale' | 'new_business_blocked'
) {
  if (!others.length) return;
  const admin = createAdmin();
  const seen = new Set<string>();
  for (const o of others) {
    if (seen.has(o.seller_id)) continue;
    seen.add(o.seller_id);
    const { data: inserted } = await admin
      .from('device_alerts')
      .upsert(
        { seller_id: o.seller_id, device_id: deviceId, staff_name: o.staff_name, reason },
        { onConflict: 'seller_id,device_id', ignoreDuplicates: true }
      )
      .select('id');
    if (inserted?.length) {
      const who = o.staff_name ?? 'one of your cashiers';
      await pushToUser(o.seller_id, {
        title: '⚠️ Possible cashier fraud',
        body:
          reason === 'new_business_blocked'
            ? `A phone used by ${who} at your shop tried to open its own Confirmed business. We blocked it.`
            : `A phone used by ${who} at your shop is now taking payments for a different business.`,
        url: '/staff',
        tag: `fraud-${deviceId}`,
      });
    }
  }
}

/** Call when a sale is created. Never throws. */
export async function trackSaleDevice(deviceId: string | null, m: Membership, userId: string) {
  if (!deviceId || m.role === 'disabled') return;
  try {
    const admin = createAdmin();
    if (m.role === 'cashier') {
      await admin.from('staff_devices').upsert(
        {
          device_id: deviceId,
          seller_id: m.sellerId,
          staff_name: m.displayName,
          user_id: userId,
          last_seen: new Date().toISOString(),
        },
        { onConflict: 'device_id,seller_id' }
      );
    }
    const { data: others } = await admin
      .from('staff_devices')
      .select('seller_id, staff_name')
      .eq('device_id', deviceId)
      .neq('seller_id', m.sellerId)
      .is('released_at', null);
    await alertOwners(deviceId, others ?? [], 'other_business_sale');
  } catch {
    // tracking must never block a sale
  }
}

/** A phone that was a cashier elsewhere in the last 30 days can't open a new business unless released. */
export async function newBusinessBlocked(deviceId: string | null) {
  if (!deviceId) return false;
  const since = new Date(Date.now() - BLOCK_DAYS * 86_400_000).toISOString();
  const { data } = await createAdmin()
    .from('staff_devices')
    .select('seller_id, staff_name')
    .eq('device_id', deviceId)
    .is('released_at', null)
    .gte('last_seen', since);
  if (!data?.length) return false;
  await alertOwners(deviceId, data, 'new_business_blocked');
  return true;
}

import webpush from 'web-push';
import { createAdmin } from '@/lib/supabase/admin';

let configured: boolean | null = null;

function setup() {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@confirmed.ng', pub, priv);
  return (configured = true);
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** Sends to every device the user has enabled. Removes dead subscriptions. Never throws. */
export async function pushToUser(userId: string, payload: PushPayload) {
  if (!setup()) return { sent: 0, reason: 'VAPID keys not set' };
  const admin = createAdmin();
  const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 3600, urgency: 'high' }
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
      }
    })
  );
  return { sent };
}

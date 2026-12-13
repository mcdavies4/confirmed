import webpush from 'web-push';
import { createAdmin } from '@/lib/supabase/admin';
import { fcmToUser } from '@/lib/fcm';

let configured: boolean | null = null;

function setup() {
  if (configured !== null) return configured;
  // Tolerate keys pasted with spaces, quotes or "=" padding.
  const clean = (k?: string) => (k ?? '').trim().replace(/^["']|["']$/g, '').replace(/=+$/, '');
  const pub = clean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = clean(process.env.VAPID_PRIVATE_KEY);
  if (!pub || !priv) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:the36thltd@outlook.com', pub, priv);
    return (configured = true);
  } catch (e) {
    // A bad browser-push key must never stop Android app alerts.
    console.error('[push] VAPID keys invalid:', (e as Error).message);
    return (configured = false);
  }
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** Sends to every device the user has enabled. Removes dead subscriptions. Never throws. */
export async function pushToUser(userId: string, payload: PushPayload) {
  // Android app first (loud sound, works with the phone locked), then any browsers.
  const app = await fcmToUser(userId, payload).catch(() => ({ sent: 0 }));
  const web = await webPushToUser(userId, payload).catch(() => ({ sent: 0 }));
  const sent = app.sent + web.sent;
  return sent ? { sent } : { sent, reason: 'No phone or browser has alerts turned on yet' };
}

async function webPushToUser(userId: string, payload: PushPayload) {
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

import crypto from 'node:crypto';
import { createAdmin } from '@/lib/supabase/admin';
import type { PushPayload } from '@/lib/push';

/**
 * Firebase Cloud Messaging (HTTP v1) for the Konfam Android app.
 * Env: FIREBASE_SERVICE_ACCOUNT = the whole service-account JSON from Firebase (Project settings → Service accounts).
 */
type SA = { project_id: string; client_email: string; private_key: string };
let cached: { token: string; exp: number } | null = null;

function account(): SA | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) as SA;
    sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    return sa;
  } catch {
    return null;
  }
}

async function accessToken(sa: SA) {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!j.access_token) throw new Error(`FCM auth failed: ${j.error ?? res.status}`);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cached.token;
}

/** Sends to every Android device the user signed in on. Loud "payments" channel. Never throws. */
export async function fcmToUser(userId: string, p: PushPayload) {
  const sa = account();
  if (!sa) return { sent: 0, reason: 'FIREBASE_SERVICE_ACCOUNT not set' };
  const admin = createAdmin();
  const { data: rows } = await admin.from('fcm_tokens').select('id, token').eq('user_id', userId);
  if (!rows?.length) return { sent: 0 };
  let sent = 0;
  try {
    const token = await accessToken(sa);
    await Promise.all(
      rows.map(async (r) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: r.token,
              notification: { title: p.title, body: p.body },
              data: { url: p.url ?? '/dashboard', tag: p.tag ?? '' },
              android: {
                priority: 'HIGH',
                ttl: '3600s',
                notification: {
                  channel_id: 'payments',
                  sound: 'konfam_cash',
                  tag: p.tag || undefined,
                  notification_priority: 'PRIORITY_MAX',
                  visibility: 'PUBLIC',
                  default_vibrate_timings: true,
                },
              },
            },
          }),
        });
        if (res.ok) sent++;
        else if (res.status === 404 || res.status === 400) {
          const j = await res.json().catch(() => ({}));
          const code = JSON.stringify(j);
          if (/UNREGISTERED|INVALID_ARGUMENT.*token|registration-token/i.test(code)) await admin.from('fcm_tokens').delete().eq('id', r.id);
        }
      })
    );
  } catch (e) {
    console.warn('[fcm]', (e as Error).message);
  }
  return { sent };
}

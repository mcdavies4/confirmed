'use client';
/**
 * Bridge to the Konfam Android app (Capacitor). The app loads konfam.xyz, and Capacitor injects
 * window.Capacitor, so we use its plugins without bundling them into the website.
 */
type Listener = { remove: () => void };
type PushPlugin = {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  addListener: (event: string, cb: (x: any) => void) => Promise<Listener>;
};
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins?: { PushNotifications?: PushPlugin } };

export function capacitor(): Cap | null {
  if (typeof window === 'undefined') return null;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return c?.isNativePlatform?.() ? c : null;
}

export const isNativeApp = () => !!capacitor() || (typeof navigator !== 'undefined' && /KonfamApp/.test(navigator.userAgent));

/** Asks for permission (if needed) and sends this phone's push token to Konfam. Returns the permission state. */
export async function registerNativePush(ask: boolean): Promise<'on' | 'off' | 'denied' | 'unsupported'> {
  const cap = capacitor();
  const push = cap?.Plugins?.PushNotifications;
  if (!push) return 'unsupported';

  let perm = (await push.checkPermissions()).receive;
  if (perm !== 'granted' && ask) perm = (await push.requestPermissions()).receive;
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';

  await new Promise<void>(async (resolve) => {
    const done = setTimeout(resolve, 10_000);
    const ok = await push.addListener('registration', async (t: { value: string }) => {
      await fetch('/api/push/app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: t.value, platform: cap?.getPlatform?.() ?? 'android' }),
      }).catch(() => null);
      clearTimeout(done);
      ok.remove();
      resolve();
    });
    // Tapping a payment alert opens the right page.
    await push.addListener('pushNotificationActionPerformed', (a: { notification?: { data?: { url?: string } } }) => {
      const url = a.notification?.data?.url;
      if (url && url.startsWith('/')) window.location.href = url;
    });
    await push.register().catch(() => resolve());
  });
  return 'on';
}

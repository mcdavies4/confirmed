'use client';
import { useEffect, useState } from 'react';
import { isNativeApp, registerNativePush } from '@/lib/native';

type State = 'loading' | 'unsupported' | 'ios-install' | 'off' | 'denied' | 'on';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export default function EnableNotifications() {
  const [state, setState] = useState<State>('loading');
  const [msg, setMsg] = useState('');
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    (async () => {
      if (isNativeApp()) {
        const r = await registerNativePush(false);
        return setState(r === 'on' ? 'on' : r === 'denied' ? 'denied' : 'off');
      }
      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return setState(isIOS && !standalone ? 'ios-install' : 'unsupported');
      }
      if (!key) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.getSubscription();
      setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, [key]);

  async function enable() {
    setMsg('');
    if (isNativeApp()) {
      const r = await registerNativePush(true);
      return setState(r === 'on' ? 'on' : r === 'denied' ? 'denied' : 'off');
    }
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off');
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key!),
        }));
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setState('on');
    } catch (e) {
      setMsg((e as Error).message || 'Could not turn on alerts');
    }
  }

  async function test() {
    setMsg('');
    const res = await fetch('/api/push/test', { method: 'POST' });
    const j = await res.json();
    setMsg(res.ok ? 'Test sent — check your notifications.' : j.error);
  }

  if (state === 'loading' || state === 'unsupported') return null;

  if (state === 'on') {
    return (
      <div className="card row small">
        <span>🔔 Payment alerts are on for this phone</span>
        <button className="btn ghost small" onClick={test}>Test</button>
        {msg && <span className="muted" style={{ flexBasis: '100%' }}>{msg}</span>}
      </div>
    );
  }

  return (
    <div className="card stack" style={{ gap: 8, borderColor: 'var(--amber)' }}>
      <div style={{ fontWeight: 700 }}>🔔 Get every payment on your phone</div>
      {state === 'ios-install' ? (
        <p className="small muted" style={{ margin: 0 }}>
          On iPhone: tap Share → <b>Add to Home Screen</b>, open Konfam from your home screen, then turn on alerts here.
        </p>
      ) : state === 'denied' ? (
        <p className="small muted" style={{ margin: 0 }}>
          Notifications are blocked. Allow them in your phone&rsquo;s Settings → Apps → Konfam (or browser settings), then reload.
        </p>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            See each payment your cashiers take, even when you&rsquo;re not in the shop.
          </p>
          <button className="btn" onClick={enable}>Turn on payment alerts</button>
        </>
      )}
      {msg && <div className="error">{msg}</div>}
    </div>
  );
}

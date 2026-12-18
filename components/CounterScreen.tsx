'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { naira, spokenAmount } from '@/lib/format';
import { announcePayment, primeAudio } from '@/lib/sound';
import { saidBillComplete, saidReceived, type VoiceLang } from '@/lib/voice';
import QR from '@/components/QR';

const TOKEN_KEY = 'cf-counter-token';

type Shop = { counter: string; business: string; code: string; settleName: string; voice: VoiceLang };
type View =
  | { type: 'idle' }
  | { type: 'sale'; id: string; amount_kobo: number; pay_bank: string | null; pay_account_number: string | null; pay_account_name: string | null; pay_amount_kobo?: number | null; expires_at: string | null; note: string | null }
  | { type: 'paid'; id: string; amount_kobo: number; payer_name: string | null; payer_bank: string | null }
  | { type: 'rejected'; amount_kobo: number }
  | { type: 'bill'; id: string; total_kobo: number; paid_kobo: number; pending_kobo: number; remaining_kobo: number; payers: number; last_paid: string | null; note: string | null }
  | { type: 'bill_paid'; id: string; total_kobo: number };

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const get = () => nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => null);
    get();
    const onVis = () => document.visibilityState === 'visible' && get();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => null);
    };
  }, [on]);
}

function Pairing({ onPaired }: { onPaired: (token: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pairWith(c: string) {
    setBusy(true);
    setError('');
    const res = await fetch('/api/counter/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: c }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not pair');
    try { localStorage.setItem(TOKEN_KEY, j.token); } catch {}
    try { window.history.replaceState(null, '', '/counter'); } catch {}
    onPaired(j.token);
  }

  async function pair(e: React.FormEvent) {
    e.preventDefault();
    await pairWith(code);
  }

  // Scanned the owner's QR: /counter?code=ABC-123 pairs straight away.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('code');
    if (c && c.replace(/[^A-Z0-9]/gi, '').length >= 6) {
      setCode(c.toUpperCase());
      pairWith(c.toUpperCase());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="wrap stack" style={{ paddingTop: 40 }}>
      <div className="brand"><span className="dot" /> Konfam counter screen</div>
      <form className="card stack" onSubmit={pair}>
        <h2 style={{ margin: 0 }}>Pair this screen</h2>
        <p className="muted small" style={{ margin: 0 }}>
          On the owner&rsquo;s phone: ⚙︎ Settings → <b>Add counter screen</b>. Scan the QR shown there with this phone&rsquo;s camera, or type the code.
        </p>
        <input
          className="amount-input"
          style={{ letterSpacing: '0.2em', textTransform: 'uppercase' }}
          placeholder="ABC-123"
          maxLength={7}
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        {error && <div className="error">{error}</div>}
        <button className="btn" disabled={busy || code.replace(/[^A-Z0-9]/gi, '').length < 6}>{busy ? 'Pairing…' : 'Pair screen'}</button>
      </form>
    </main>
  );
}

function useIOS() {
  const [ios, setIos] = useState({ isIOS: false, standalone: false });
  useEffect(() => {
    const ua = navigator.userAgent;
    const isIOS = /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIos({ isIOS, standalone });
  }, []);
  return ios;
}

export default function CounterScreen() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [started, setStarted] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const [view, setView] = useState<View>({ type: 'idle' });
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const spoken = useRef(new Set<string>());
  const lastBillPaid = useRef<string | null>(null);
  const tick = useRef(0);
  const { isIOS, standalone } = useIOS();

  useEffect(() => {
    try { setToken(localStorage.getItem(TOKEN_KEY)); } catch { setToken(null); }
  }, []);

  useWakeLock(started);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const speakFor = useCallback((v: View, voice: VoiceLang) => {
    if (v.type === 'paid' && !spoken.current.has(v.id)) {
      spoken.current.add(v.id);
      announcePayment(saidReceived(v.amount_kobo, v.payer_name, voice));
    } else if (v.type === 'bill_paid' && !spoken.current.has(`bill-${v.id}`)) {
      spoken.current.add(`bill-${v.id}`);
      announcePayment(saidBillComplete(v.total_kobo, voice));
    } else if (v.type === 'bill' && v.last_paid && v.last_paid !== lastBillPaid.current) {
      if (lastBillPaid.current !== null) {
        const left = spokenAmount(v.remaining_kobo);
        announcePayment(voice === 'pcm' ? `Payment don land. ${left} remain.` : `Payment received. ${left} left.`);
      }
      lastBillPaid.current = v.last_paid;
    }
  }, []);

  // Poll loop: fast while a payment is open, slow when idle. Ask Paystack directly every ~20s as a webhook fallback.
  useEffect(() => {
    if (!token) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      let wait = 8000;
      try {
        tick.current++;
        const r = await fetch(`/api/counter/state${tick.current % 10 === 0 ? '?verify=1' : ''}`, {
          headers: { 'x-counter-token': token },
          cache: 'no-store',
        });
        if (r.status === 401) {
          try { localStorage.removeItem(TOKEN_KEY); } catch {}
          setToken(null);
          return;
        }
        const j = await r.json();
        setShop(j.shop);
        setView(j.view);
        setOffline(false);
        if (started) speakFor(j.view, j.shop.voice);
        wait = j.poll ?? 8000;
      } catch {
        setOffline(true);
        wait = 5000;
      }
      if (!stop) timer = setTimeout(run, wait);
    };
    run();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [token, started, speakFor]);

  if (token === undefined) return null;
  if (!token) return <Pairing onPaired={setToken} />;

  if (!started) {
    return (
      <button
        className="counter-start"
        onClick={() => {
          primeAudio();
          setStarted(true);
          document.documentElement.requestFullscreen?.().catch(() => null);
        }}
      >
        <div className="brand" style={{ justifyContent: 'center', fontSize: 28 }}><span className="dot" /> {shop?.business || 'Konfam'}</div>
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 18 }}>Tap to start counter screen</div>
        <div className="muted" style={{ marginTop: 8 }}>Turns on sound and keeps the screen awake</div>
        {isIOS && (
          <div className="ios-tips" onClick={(e) => e.stopPropagation()}>
            <b>iPhone / iPad setup (once):</b>
            {!standalone && <span>1. Tap Share → <b>Add to Home Screen</b>, then open &ldquo;Counter&rdquo; from the home screen.</span>}
            <span>{standalone ? '1.' : '2.'} Turn the <b>silent switch off</b> and volume up — iPhones mute web sounds in silent mode.</span>
            <span>{standalone ? '2.' : '3.'} Settings → Display &amp; Brightness → <b>Auto-Lock: Never</b>.</span>
            <span>{standalone ? '3.' : '4.'} Optional: Settings → Accessibility → <b>Guided Access</b> to lock the device to this screen.</span>
          </div>
        )}
      </button>
    );
  }

  const header = shop && (
    <div className="c-head">
      <div className="brand"><span className="dot" /> {shop.business}</div>
      <div className="c-code">Shop code <b>{shop.code}</b></div>
    </div>
  );
  const settles = shop && <div className="c-settles">Money settles to <b>{shop.settleName}</b></div>;

  if (view.type === 'paid' || view.type === 'bill_paid') {
    return (
      <div className="paid-screen c-paid">
        <div className="tick">✓</div>
        <div style={{ fontSize: 26, fontWeight: 900 }}>{view.type === 'bill_paid' ? 'BILL COMPLETE' : 'PAYMENT CONFIRMED'}</div>
        <div className="c-big">{naira(view.type === 'paid' ? view.amount_kobo : view.total_kobo)}</div>
        {view.type === 'paid' && view.payer_name && (
          <div style={{ fontSize: 22, fontWeight: 700 }}>from {view.payer_name}{view.payer_bank ? ` · ${view.payer_bank}` : ''}</div>
        )}
        {view.type === 'paid' && (
          <div className="receipt-qr" style={{ marginTop: 14 }}>
            <QR path={`/r/${view.id}`} size={130} />
            <div style={{ fontWeight: 800, fontSize: 18, maxWidth: 170, textAlign: 'left' }}>Scan for your receipt</div>
          </div>
        )}
        <div style={{ opacity: 0.8, marginTop: 8 }}>{shop?.business} · code {shop?.code}</div>
      </div>
    );
  }

  return (
    <main className="counter">
      {header}
      {offline && <div className="error center">No internet — reconnecting… Do not accept payment until this clears.</div>}

      {view.type === 'idle' && (
        <div className="c-idle">
          <div className="c-idle-title">Pay by transfer here</div>
          <div className="muted" style={{ fontSize: 20 }}>The cashier will show your amount and account number on this screen.</div>
          <div className="c-rule">Only pay to an account shown on this screen. Never to a number someone reads out.</div>
        </div>
      )}

      {view.type === 'rejected' && (
        <div className="c-idle">
          <div className="c-idle-title" style={{ color: 'var(--red)' }}>Payment rejected</div>
          <div style={{ fontSize: 20 }}>The wrong amount was sent or the bank blocked it. Please check with your bank and ask the cashier for a new account number.</div>
        </div>
      )}

      {view.type === 'sale' && (
        <div className="c-sale">
          <div className="c-left">
            <div className="muted c-label">{view.pay_account_number ? 'Transfer exactly' : 'Pay exactly'}</div>
            <div className="c-big">{naira(view.pay_amount_kobo ?? view.amount_kobo)}</div>
            {view.note && <div className="muted" style={{ fontSize: 18 }}>{view.note}</div>}
            {view.pay_account_number ? (
              <>
                <div className="muted c-label" style={{ marginTop: 18 }}>to</div>
                <div className="c-bank">{view.pay_bank}</div>
                <div className="c-acct">{view.pay_account_number.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}</div>
                <div style={{ fontSize: 20 }}>{view.pay_account_name}</div>
              </>
            ) : (
              <div style={{ fontSize: 24, marginTop: 18 }}>Scan the code with your phone camera to see the account number or pay by card.</div>
            )}
            {view.expires_at && (
              <span className="pill wait" style={{ marginTop: 14, fontSize: 16 }}>
                <span className="pulse" /> Waiting for transfer ·{' '}
                {Math.max(0, Math.floor((Date.parse(view.expires_at) - now) / 60000))}:
                {String(Math.max(0, Math.floor(((Date.parse(view.expires_at) - now) % 60000) / 1000))).padStart(2, '0')}
              </span>
            )}
          </div>
          <div className="c-right">
            <QR path={`/pay/${view.id}`} size={220} label="Scan to pay by transfer or card" />
          </div>
        </div>
      )}

      {view.type === 'bill' && (
        <div className="c-sale">
          <div className="c-left">
            <div className="muted c-label">Split bill{view.note ? ` · ${view.note}` : ''}</div>
            <div className="c-big">{naira(view.total_kobo)}</div>
            <div className="progress" style={{ height: 16, margin: '10px 0' }}>
              <span className="p-paid" style={{ width: `${Math.min(100, (view.paid_kobo / view.total_kobo) * 100)}%` }} />
              <span className="p-pend" style={{ width: `${Math.min(100, (view.pending_kobo / view.total_kobo) * 100)}%` }} />
            </div>
            <div style={{ fontSize: 22 }}>
              <b>{naira(view.paid_kobo)}</b> paid by {view.payers} · <b style={{ color: 'var(--amber)' }}>{naira(view.remaining_kobo)}</b> left
            </div>
          </div>
          <div className="c-right">
            <QR path={`/b/${view.id}`} size={220} label="Everyone scans to pay their own share" />
          </div>
        </div>
      )}

      {settles}
      <div className="c-foot">{shop?.counter} · Konfam</div>
    </main>
  );
}

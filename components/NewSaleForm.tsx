'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { primeAudio } from '@/lib/sound';
import { breakdown, type PricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';

type Item = { id: string; name: string; price_kobo: number };
const QUICK = [500, 1000, 2000, 5000];

export default function NewSaleForm({
  cfg,
  showFees,
  items = [],
  counters = [],
}: {
  cfg: PricingConfig;
  showFees: boolean;
  items?: Item[];
  counters?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<'' | 'sale' | 'bill'>('');
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [counterId, setCounterId] = useState('');

  useEffect(() => {
    let saved = '';
    try { saved = localStorage.getItem('cf-counter') ?? ''; } catch {}
    if (counters.some((c) => c.id === saved)) setCounterId(saved);
    else if (counters.length === 1) setCounterId(counters[0].id);
  }, [counters]);

  function pickCounter(id: string) {
    setCounterId(id);
    try { localStorage.setItem('cf-counter', id); } catch {}
  }

  const cartLines = useMemo(
    () => items.filter((i) => cart[i.id]).map((i) => ({ ...i, qty: cart[i.id] })),
    [items, cart]
  );
  const cartKobo = cartLines.reduce((t, l) => t + l.price_kobo * l.qty, 0);
  const usingCart = cartLines.length > 0;
  const value = usingCart ? cartKobo / 100 : Number(amount.replace(/,/g, '')) || 0;
  const display = value ? value.toLocaleString('en-NG') : '';

  function add(id: string, d: number) {
    setCart((c) => {
      const q = Math.max(0, Math.min(99, (c[id] ?? 0) + d));
      const next = { ...c };
      if (q) next[id] = q;
      else delete next[id];
      return next;
    });
  }

  async function submit(kind: 'sale' | 'bill') {
    primeAudio(); // this tap unlocks the voice alert on the next screen
    setBusy(kind);
    setError('');
    const payload = usingCart
      ? { cart: cartLines.map((l) => ({ id: l.id, qty: l.qty })), note: note || null, counterId: counterId || null }
      : { amount: value, note: note || null, counterId: counterId || null };
    const res = await fetch(kind === 'sale' ? '/api/sales' : '/api/bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) {
      setBusy('');
      return setError(j.error || 'Could not create');
    }
    router.push(kind === 'sale' ? `/sale/${j.id}` : `/bill/${j.id}`);
  }

  async function record(kind: 'cash' | 'pos') {
    const label = kind === 'cash' ? 'cash' : 'POS';
    if (!confirm(`Record ₦${display} paid by ${label}?`)) return;
    setBusy('sale');
    setError('');
    const payload = usingCart
      ? { kind, cart: cartLines.map((l) => ({ id: l.id, qty: l.qty })), note: note || null }
      : { kind, amount: value, note: note || null };
    const res = await fetch('/api/till', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    setBusy('');
    if (!res.ok) return setError(j.error || 'Could not record');
    setFlash(`✓ Recorded ₦${display} ${label}`);
    setTimeout(() => setFlash(''), 2500);
    clear();
    router.refresh();
  }

  function clear() {
    setAmount('');
    setCart({});
    setNote('');
  }

  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        submit('sale');
      }}
    >
      <div className="row">
        <label htmlFor="amt" style={{ margin: 0 }}>New sale</label>
        {counters.length > 0 && (
          <select
            aria-label="Counter screen"
            value={counterId}
            onChange={(e) => pickCounter(e.target.value)}
            style={{ width: 'auto', padding: '6px 10px', fontSize: 14 }}
          >
            <option value="">No counter screen</option>
            {counters.map((c) => (
              <option key={c.id} value={c.id}>🖥️ {c.name}</option>
            ))}
          </select>
        )}
      </div>

      {items.length > 0 && (
        <div className="item-grid">
          {items.map((i) => (
            <button
              type="button"
              key={i.id}
              className={`item-btn${cart[i.id] ? ' on' : ''}`}
              onClick={() => add(i.id, 1)}
            >
              {cart[i.id] ? <span className="item-qty">{cart[i.id]}</span> : null}
              <span className="item-name">{i.name}</span>
              <span className="item-price">{naira(i.price_kobo)}</span>
            </button>
          ))}
        </div>
      )}

      {usingCart && (
        <div className="cart">
          {cartLines.map((l) => (
            <div key={l.id} className="row small">
              <span>{l.qty}× {l.name}</span>
              <span className="row" style={{ gap: 6 }}>
                <b>{naira(l.price_kobo * l.qty)}</b>
                <button type="button" className="qty-btn" onClick={() => add(l.id, -1)} aria-label={`Remove one ${l.name}`}>−</button>
                <button type="button" className="qty-btn" onClick={() => add(l.id, 1)} aria-label={`Add one ${l.name}`}>+</button>
              </span>
            </div>
          ))}
        </div>
      )}

      <input
        id="amt"
        className="amount-input"
        inputMode="numeric"
        placeholder="₦0"
        readOnly={usingCart}
        value={display ? `₦${display}` : ''}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
      />
      {!usingCart && (
        <div className="quick">
          {QUICK.map((q) => (
            <button type="button" key={q} onClick={() => setAmount(String(value + q))}>
              +{q >= 1000 ? `${q / 1000}k` : q}
            </button>
          ))}
        </div>
      )}

      {showFees && value >= 100 && (() => {
        const b = breakdown(Math.round(value * 100), cfg);
        return (
          <div className="small muted center" style={{ marginTop: -4 }}>
            Proceeds before Bachs processing fee <b style={{ color: 'var(--green)' }}>{naira(b.sellerBeforeBachsKobo)}</b>
            {' '}· Confirmed {naira(b.platformKobo)} · Bachs fee varies by payment method/account
          </div>
        );
      })()}

      <input
        placeholder={usingCart ? 'Note (optional) — e.g. Table 4' : 'Note (optional) — e.g. 2 crates Coke'}
        maxLength={80}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <div className="error">{error}</div>}

      <div className="row" style={{ gap: 8 }}>
        {value > 0 && (
          <button type="button" className="btn ghost" style={{ width: 'auto' }} onClick={clear}>Clear</button>
        )}
        <button className="btn" disabled={!!busy || value < 100}>
          {busy === 'sale' ? 'Creating…' : value ? `Create sale · ₦${display}` : 'Create sale'}
        </button>
      </div>
      <button
        type="button"
        className="btn ghost"
        disabled={!!busy || value < 200}
        onClick={() => submit('bill')}
      >
        {busy === 'bill' ? 'Opening bill…' : '👥 Split this bill between people'}
      </button>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn ghost small" style={{ flex: 1 }} disabled={!!busy || value < 1} onClick={() => record('cash')}>
          💵 Paid cash
        </button>
        <button type="button" className="btn ghost small" style={{ flex: 1 }} disabled={!!busy || value < 1} onClick={() => record('pos')}>
          💳 Paid by POS
        </button>
      </div>
      {flash && <div className="ok center">{flash}</div>}
    </form>
  );
}

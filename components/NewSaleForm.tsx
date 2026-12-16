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
  const [keypad, setKeypad] = useState(false);
  const [more, setMore] = useState(false);

  // "Just my phone" shops get a POS-style keypad instead of the phone keyboard.
  useEffect(() => {
    const read = () => {
      try { setKeypad(localStorage.getItem('konfam.sellmode') === 'phone'); } catch {}
    };
    read();
    window.addEventListener('konfam-mode', read);
    return () => window.removeEventListener('konfam-mode', read);
  }, []);

  function press(k: string) {
    setAmount((a) => {
      if (k === 'del') return a.slice(0, -1);
      if (k === 'clear') return '';
      const next = (a + k).replace(/^0+/, '');
      return next.length > 7 ? a : next;
    });
  }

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
      <label htmlFor="amt" style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Take payment</label>
      {counters.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="small muted">Show the account number on</span>
          <div className="seg" role="radiogroup" aria-label="Where to show the account number">
            <button type="button" role="radio" aria-checked={!counterId} className={!counterId ? 'on' : ''} onClick={() => pickCounter('')}>
              This phone
            </button>
            {counters.map((c) => (
              <button type="button" role="radio" key={c.id} aria-checked={counterId === c.id} className={counterId === c.id ? 'on' : ''} onClick={() => pickCounter(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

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
        className={`amount-input${keypad && !usingCart ? ' keypad-display' : ''}`}
        inputMode={keypad ? 'none' : 'numeric'}
        placeholder="₦0"
        readOnly={usingCart || keypad}
        value={display ? `₦${display}` : ''}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
      />
      {keypad && !usingCart ? (
        <div className="keypad" role="group" aria-label="Amount keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map((k) => (
            <button type="button" key={k} onClick={() => press(k)}>{k}</button>
          ))}
          <button type="button" onClick={() => press('del')} onContextMenu={(e) => { e.preventDefault(); press('clear'); }} aria-label="Delete last digit">⌫</button>
        </div>
      ) : (
        !usingCart && (
          <div className="quick">
            {QUICK.map((q) => (
              <button type="button" key={q} onClick={() => setAmount(String(value + q))}>
                +{q >= 1000 ? `${q / 1000}k` : q}
              </button>
            ))}
          </div>
        )
      )}

      {showFees && value >= 100 && (() => {
        const b = breakdown(Math.round(value * 100), cfg);
        return (
          <div className="small muted center" style={{ marginTop: -4 }}>
            You receive <b style={{ color: 'var(--green)' }}>{naira(b.sellerKobo)}</b>
            {' '}· {cfg.processorName} {naira(b.paystackKobo)} · Konfam {naira(b.platformKobo)}
          </div>
        );
      })()}

      {(!keypad || more) && <input
        placeholder={usingCart ? 'Note (optional) — e.g. Table 4' : 'Note (optional) — e.g. 2 crates Coke'}
        maxLength={80}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />}
      {error && <div className="error">{error}</div>}

      <div className="row" style={{ gap: 8 }}>
        {value > 0 && (
          <button type="button" className="btn ghost" style={{ width: 'auto' }} onClick={clear}>Clear</button>
        )}
        <button className="btn" disabled={!!busy || value < 100}>
          {busy === 'sale' ? 'Creating…' : keypad ? (value ? `Charge ₦${display}` : 'Charge') : value ? `Create sale · ₦${display}` : 'Create sale'}
        </button>
      </div>
      {keypad && !more && (
        <button type="button" className="linkish small" style={{ alignSelf: 'center' }} onClick={() => setMore(true)}>
          Note, split bill, cash or POS
        </button>
      )}
      {(!keypad || more) && <>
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
      </>}
      {flash && <div className="ok center">{flash}</div>}
    </form>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { naira } from '@/lib/format';
import CopyButton from '@/components/CopyButton';
import PayAnotherWay from '@/components/PayAnotherWay';

type View = {
  total_kobo: number;
  status: 'open' | 'paid' | 'cancelled' | 'closed';
  note: string | null;
  paidKobo: number;
  pendingKobo: number;
  remainingKobo: number;
  openKobo: number;
  payers: number;
};
type Part = {
  id: string;
  amount_kobo: number;
  pay_bank: string | null;
  pay_account_number: string | null;
  pay_account_name: string | null;
  pay_amount_kobo?: number | null;
  checkout_url?: string | null;
  expires_at: string | null;
  status: string;
};

export default function PublicBill({
  billId,
  initial,
  business,
  shopCode,
  settleName,
}: {
  billId: string;
  initial: View;
  business: string;
  shopCode: string;
  settleName: string;
}) {
  const [v, setV] = useState(initial);
  const [amount, setAmount] = useState('');
  const [part, setPart] = useState<Part | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Restore "my share" if they refresh the page
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`cf-bill-${billId}`);
      if (saved) setPart(JSON.parse(saved));
    } catch {}
  }, [billId]);

  useEffect(() => {
    if (v.status !== 'open' && part?.status !== 'pending') return;
    let tick = 0;
    const returned = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('done');
    if (returned) tick = 4; // first poll after returning from checkout asks Paystack
    const t = setInterval(async () => {
      tick++;
      const q = part && part.status === 'pending' ? `?part=${part.id}${tick % 5 === 0 ? '&verify=1' : ''}` : '';
      try {
        const r = await fetch(`/api/b/${billId}${q}`, { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json();
        setV(j.bill);
        if (j.part && part) {
          const next = { ...part, status: j.part.status };
          setPart(next);
          try { localStorage.setItem(`cf-bill-${billId}`, JSON.stringify(next)); } catch {}
        }
      } catch {}
    }, 4000);
    return () => clearInterval(t);
  }, [billId, v.status, part]);

  async function take(n: number) {
    setBusy(true);
    setError('');
    const res = await fetch(`/api/b/${billId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: n }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not create your share');
    setPart(j.part);
    try { localStorage.setItem(`cf-bill-${billId}`, JSON.stringify(j.part)); } catch {}
  }

  const value = Number(amount) || 0;
  const openNaira = v.openKobo / 100;
  const splitN = (n: number) => Math.min(openNaira, Math.ceil(v.total_kobo / 100 / n));
  const pctPaid = Math.min(100, (v.paidKobo / v.total_kobo) * 100);

  return (
    <main className="wrap stack">
      <div className="brand"><span className="dot" /> {business}</div>

      <div className="shop-strip">
        <div>
          <div className="small muted">Shop code</div>
          <div className="shop-code">{shopCode}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="small muted">Settles to</div>
          <div style={{ fontWeight: 800 }}>{settleName}</div>
        </div>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <div className="row">
          <div>
            <div className="small muted">Bill total</div>
            <div className="total">{naira(v.total_kobo)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="small muted">Left to pay</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--amber)' }}>{naira(v.remainingKobo)}</div>
          </div>
        </div>
        <div className="progress"><span className="p-paid" style={{ width: `${pctPaid}%` }} /></div>
        <div className="small muted">{v.payers} paid so far{v.note ? ` · ${v.note}` : ''}</div>
      </div>

      {part ? (
        part.status === 'paid' ? (
          <div className="stack">
            <div className="card center" style={{ background: 'var(--green)', color: 'var(--green-ink)', fontWeight: 800, fontSize: 20 }}>
              ✓ Your {naira(part.amount_kobo)} is received. Thank you!
            </div>
            <a href={`/r/${part.id}`} className="btn ghost">View my receipt</a>
          </div>
        ) : part.status === 'pending' ? (
          <div className="card pay-box stack" style={{ gap: 6 }}>
            <div className="muted small">{part.pay_account_number ? 'Transfer exactly' : 'Pay exactly'}</div>
            <div className="pay-amount">{naira(part.pay_amount_kobo ?? part.amount_kobo)}</div>
            {part.pay_account_number ? (
              <>
                <div className="bank">{part.pay_bank}</div>
                <div className="acct">{part.pay_account_number.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}</div>
                <div className="muted">{part.pay_account_name}</div>
                <CopyButton text={part.pay_account_number} />
              </>
            ) : (
              part.checkout_url && <a className="btn" href={part.checkout_url}>Pay now — transfer or card</a>
            )}
            <PayAnotherWay saleId={part.id} compact />
            <span className="pill wait" style={{ alignSelf: 'center' }}><span className="pulse" /> Waiting for your transfer</span>
          </div>
        ) : (
          <div className="stack">
            <div className="error">Your share expired or was rejected. Make a new one below.</div>
            <button className="btn ghost" onClick={() => { setPart(null); try { localStorage.removeItem(`cf-bill-${billId}`); } catch {} }}>
              Start again
            </button>
          </div>
        )
      ) : v.status === 'paid' ? (
        <div className="card center" style={{ background: 'var(--green)', color: 'var(--green-ink)', fontWeight: 800, fontSize: 20 }}>
          ✓ This bill is fully paid
        </div>
      ) : v.status !== 'open' ? (
        <div className="error center">This bill is closed. Ask the cashier.</div>
      ) : (
        <div className="card stack" style={{ gap: 10 }}>
          <div style={{ fontWeight: 800 }}>How much are you paying?</div>
          <div className="quick">
            {[2, 3, 4, 5].map((n) => (
              <button type="button" key={n} disabled={splitN(n) < 100} onClick={() => setAmount(String(splitN(n)))}>
                ÷{n}
              </button>
            ))}
          </div>
          <input
            className="amount-input"
            style={{ fontSize: 32 }}
            inputMode="numeric"
            placeholder="₦0"
            value={value ? `₦${value.toLocaleString('en-NG')}` : ''}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
          />
          <button type="button" className="btn ghost small" disabled={!openNaira} onClick={() => setAmount(String(openNaira))}>
            Pay everything left ({naira(v.openKobo)})
          </button>
          {error && <div className="error">{error}</div>}
          <button className="btn" disabled={busy || value < 100} onClick={() => take(value)}>
            {busy ? 'Getting account…' : value ? `Get account number for ${naira(value * 100)}` : 'Get account number'}
          </button>
        </div>
      )}

      <p className="small muted center" style={{ margin: 0 }}>
        Each person gets their own one-time account number. Check the shop code matches the one at the counter.
      </p>
    </main>
  );
}

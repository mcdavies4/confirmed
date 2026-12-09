'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { primeAudio } from '@/lib/sound';
import { breakdown, type PricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';

const QUICK = [500, 1000, 2000, 5000];

export default function NewSaleForm({ cfg, showFees }: { cfg: PricingConfig; showFees: boolean }) {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const value = Number(amount.replace(/,/g, '')) || 0;
  const display = value ? value.toLocaleString('en-NG') : '';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    primeAudio(); // this tap unlocks the voice alert on the next screen
    setBusy(true);
    setError('');
    const res = await fetch('/api/sales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: value, note: note || null }),
    });
    const j = await res.json();
    if (!res.ok) {
      setBusy(false);
      return setError(j.error || 'Could not create sale');
    }
    router.push(`/sale/${j.id}`);
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <label htmlFor="amt" style={{ margin: 0 }}>New sale</label>
      <input
        id="amt"
        className="amount-input"
        inputMode="numeric"
        placeholder="₦0"
        value={display ? `₦${display}` : ''}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
      />
      <div className="quick">
        {QUICK.map((q) => (
          <button type="button" key={q} onClick={() => setAmount(String(value + q))}>
            +{q >= 1000 ? `${q / 1000}k` : q}
          </button>
        ))}
      </div>
      {showFees && value >= 100 && (() => {
        const b = breakdown(value * 100, cfg);
        return (
          <div className="small muted center" style={{ marginTop: -4 }}>
            You receive <b style={{ color: 'var(--green)' }}>{naira(b.sellerKobo)}</b>
            {' '}· Paystack {naira(b.paystackKobo)} · Confirmed {naira(b.platformKobo)}
          </div>
        );
      })()}
      <input
        placeholder="Note (optional) — e.g. 2 crates Coke"
        maxLength={80}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ gap: 8 }}>
        {value > 0 && (
          <button type="button" className="btn ghost" style={{ width: 'auto' }} onClick={() => setAmount('')}>
            Clear
          </button>
        )}
        <button className="btn" disabled={busy || value < 100}>
          {busy ? 'Creating…' : value ? `Create sale · ₦${display}` : 'Create sale'}
        </button>
      </div>
    </form>
  );
}

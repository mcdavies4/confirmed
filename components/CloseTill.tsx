'use client';
import { useState } from 'react';
import Link from 'next/link';
import { naira } from '@/lib/format';
import type { TillTotals } from '@/lib/close';

type Close = {
  float_kobo: number;
  transfer_kobo: number;
  cash_kobo: number;
  pos_kobo: number;
  expected_cash_kobo: number;
  counted_cash_kobo: number;
  difference_kobo: number;
  created_at: string;
};

function Result({ c }: { c: Close }) {
  const d = c.difference_kobo;
  return (
    <div className="stack">
      <div
        className="card center"
        style={{
          background: d === 0 ? 'var(--green)' : d < 0 ? 'rgba(239,68,68,.18)' : 'rgba(245,179,1,.18)',
          color: d === 0 ? 'var(--green-ink)' : 'var(--text)',
          borderColor: d === 0 ? 'var(--green)' : d < 0 ? 'var(--red)' : 'var(--amber)',
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 14 }}>TILL CLOSED</div>
        <div style={{ fontSize: 34, fontWeight: 900 }}>
          {d === 0 ? 'Balanced ✓' : d < 0 ? `${naira(-d)} short` : `${naira(d)} over`}
        </div>
      </div>
      <div className="card stack small" style={{ gap: 8 }}>
        <div className="row"><span>Transfers (confirmed)</span><b>{naira(c.transfer_kobo)}</b></div>
        <div className="row"><span>POS</span><b>{naira(c.pos_kobo)}</b></div>
        <div className="row"><span>Cash sales</span><b>{naira(c.cash_kobo)}</b></div>
        <div className="row"><span>Starting float</span><b>{naira(c.float_kobo)}</b></div>
        <div className="row"><span>Cash expected in drawer</span><b>{naira(c.expected_cash_kobo)}</b></div>
        <div className="row"><span>Cash counted</span><b>{naira(c.counted_cash_kobo)}</b></div>
      </div>
      <p className="small muted center" style={{ margin: 0 }}>The owner has been sent this result.</p>
      <Link href="/dashboard" className="btn ghost">Back to dashboard</Link>
    </div>
  );
}

export default function CloseTill({ totals, existing }: { totals: TillTotals; existing: Close | null }) {
  const [done, setDone] = useState<Close | null>(existing);
  const [float, setFloat] = useState('');
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (done) return <Result c={done} />;

  const floatK = (Number(float) || 0) * 100;
  const expected = floatK + totals.cashKobo;
  const countedK = counted === '' ? null : Number(counted) * 100;
  const diff = countedK === null ? null : countedK - expected;
  const money = (v: string, set: (s: string) => void, ph: string) => (
    <input
      inputMode="numeric"
      placeholder={ph}
      value={v ? `₦${Number(v).toLocaleString('en-NG')}` : ''}
      onChange={(e) => set(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
    />
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (countedK === null) return setError('Enter the cash you counted (₦0 if none)');
    if (diff !== null && diff < 0 && !confirm(`You are ${naira(-diff)} short. Close anyway?`)) return;
    setBusy(true);
    setError('');
    const res = await fetch('/api/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ float: Number(float) || 0, counted: Number(counted) || 0, note: note || null }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not close');
    setDone(j.close);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="card stack small" style={{ gap: 8 }}>
        <div className="row"><span>Transfers confirmed ({totals.transferCount})</span><b>{naira(totals.transferKobo)}</b></div>
        <div className="row"><span>POS recorded ({totals.posCount})</span><b>{naira(totals.posKobo)}</b></div>
        <div className="row"><span>Cash recorded ({totals.cashCount})</span><b>{naira(totals.cashKobo)}</b></div>
        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          <span>Total takings</span><b>{naira(totals.transferKobo + totals.posKobo + totals.cashKobo)}</b>
        </div>
        <p className="muted" style={{ margin: 0 }}>Transfers go straight to the bank — only cash needs counting.</p>
      </div>

      <div className="card stack">
        <div>
          <label>Cash you started with (float)</label>
          {money(float, setFloat, '₦0')}
        </div>
        <div className="row small"><span className="muted">Cash that should be in the drawer</span><b>{naira(expected)}</b></div>
        <div>
          <label>Cash you counted now</label>
          {money(counted, setCounted, 'Count the drawer')}
        </div>
        {diff !== null && (
          <div className={diff === 0 ? 'ok' : 'error'} style={diff > 0 ? { color: 'var(--amber)', background: 'rgba(245,179,1,.1)', borderColor: 'rgba(245,179,1,.4)' } : {}}>
            {diff === 0 ? '✓ Balanced' : diff < 0 ? `${naira(-diff)} short` : `${naira(diff)} over`}
          </div>
        )}
        <input placeholder="Note (optional) — e.g. gave ₦2,000 change from own pocket" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <div className="error">{error}</div>}
        <button className="btn" disabled={busy || counted === ''}>{busy ? 'Closing…' : 'Close till and send to owner'}</button>
      </div>
    </form>
  );
}

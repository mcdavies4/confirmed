'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isNativeApp } from '@/lib/native';

/** Monthly plan (no Konfam fee per sale) + nightly vs manual payouts. Owners only. */
export default function PlanCard({
  planUntil,
  priceKobo,
  payoutMode,
  notice,
}: {
  planUntil: string | null;
  priceKobo: number;
  payoutMode: 'nightly' | 'manual';
  notice: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(payoutMode);
  const [err, setErr] = useState('');
  // Google Play billing rules: no plan purchase inside the Android app. Status only.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isNativeApp()), []);
  const active = !!planUntil && Date.parse(planUntil) > Date.now();
  const until = planUntil ? new Date(planUntil).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const price = `₦${(priceKobo / 100).toLocaleString('en-NG')}`;

  async function pay() {
    setBusy(true);
    setErr('');
    const res = await fetch('/api/plan', { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.url) return void (window.location.href = j.url);
    setBusy(false);
    setErr(j.error || 'Could not start payment');
  }

  async function changeMode(next: 'nightly' | 'manual') {
    setMode(next);
    await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payout_mode: next }) });
    router.refresh();
  }

  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div>
        <div className="small muted">Konfam plan</div>
        {active ? (
          <b>Monthly plan · no Konfam fee on any sale until {until}</b>
        ) : (
          <b>Pay as you go · small Konfam fee per sale (free under ₦1,000)</b>
        )}
      </div>
      {priceKobo > 0 && !inApp && (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            {price} a month removes Konfam&rsquo;s fee from every sale. Worth it once you take more than about {price} in Konfam fees a
            month. You only ever pay Bachs&rsquo;s processing fee.
          </p>
          <button className="btn" onClick={pay} disabled={busy}>
            {busy ? 'Opening payment…' : active ? `Add 30 days · ${price}` : `Switch to monthly · ${price}`}
          </button>
        </>
      )}
      {notice === 'paid' && <div className="ok small">Plan payment confirmed ✓</div>}
      {notice === 'pending' && <div className="small muted">Waiting for Bachs to confirm your plan payment — refresh in a minute.</div>}
      {err && <div className="error">{err}</div>}

      <hr style={{ border: 0, borderTop: '1px solid var(--line, #e5e7eb)', margin: '4px 0' }} />
      <div className="small muted">Payouts to your bank</div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <button className={`btn small ${mode === 'nightly' ? '' : 'ghost'}`} onClick={() => changeMode('nightly')}>Every night (cheapest)</button>
        <button className={`btn small ${mode === 'manual' ? '' : 'ghost'}`} onClick={() => changeMode('manual')}>Only when I tap</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Bachs charges a small fee per payout, so one payout each night saves money. You can still tap &ldquo;Send to my bank now&rdquo;
        on the Money page any time.
      </p>
    </div>
  );
}

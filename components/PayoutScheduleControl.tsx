'use client';
import { useState } from 'react';

export default function PayoutScheduleControl({ initialInterval, enabled = true }: { initialInterval: string; enabled?: boolean }) {
  const [interval, setInterval] = useState(initialInterval || 'manual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function save(next: 'instant' | 'daily' | 'manual') {
    setBusy(true); setError(''); setMessage('');
    try {
      const res = await fetch('/api/money/payout-schedule', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interval: next }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update payout schedule');
      setInterval(next);
      setMessage(next === 'manual' ? 'Automatic payouts paused.' : `Automatic ${next} payouts enabled.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row"><span className="small muted">NGN automatic payout schedule</span><b>{interval}</b></div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" disabled={!enabled || busy || interval === 'instant'} onClick={() => save('instant')}>{busy ? 'Saving…' : 'Enable instant payouts'}</button>
        <button className="btn ghost" disabled={!enabled || busy || interval === 'manual'} onClick={() => save('manual')}>Pause</button>
      </div>
      {!enabled && <p className="small muted" style={{ margin: 0 }}>Payout controls become available when Bachs activates merchant payouts.</p>}
      <p className="small muted" style={{ margin: 0 }}>Instant means Bachs starts a payout after eligible collections settle. It is not a guarantee of immediate bank delivery.</p>
      {message && <div className="ok">{message}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}

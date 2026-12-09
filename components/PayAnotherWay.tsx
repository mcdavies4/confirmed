'use client';
import { useState } from 'react';

/** Opens the Bachs-hosted one-time bank-transfer checkout created for this sale. */
export default function PayAnotherWay({ saleId, compact = false }: { saleId: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function go() {
    setBusy(true); setError('');
    const res = await fetch(`/api/pay/${saleId}/checkout`, { method: 'POST' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.url) { setBusy(false); setError(json.error || 'Could not open secure checkout'); return; }
    window.location.href = json.url;
  }
  return <div className="stack" style={{ gap: 6 }}>
    <button type="button" className={`btn${compact ? ' ghost small' : ''}`} disabled={busy} onClick={go}>{busy ? 'Opening secure checkout…' : 'Open secure checkout'}</button>
    {error && <div className="error">{error}</div>}
  </div>;
}

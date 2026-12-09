'use client';
import { useState } from 'react';

/** Opens Paystack checkout (card, USSD, bank app) for this sale. Confirmation still comes from Paystack, not the customer. */
export default function PayAnotherWay({ saleId, compact = false }: { saleId: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function go() {
    setBusy(true);
    setError('');
    const res = await fetch(`/api/pay/${saleId}/checkout`, { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.url) {
      setBusy(false);
      return setError(j.error || 'Could not open checkout');
    }
    window.location.href = j.url;
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <button type="button" className={`btn ghost${compact ? ' small' : ''}`} disabled={busy} onClick={go}>
        {busy ? 'Opening secure checkout…' : '💳 Pay with card, USSD or bank app instead'}
      </button>
      {error && <div className="error">{error}</div>}
    </div>
  );
}

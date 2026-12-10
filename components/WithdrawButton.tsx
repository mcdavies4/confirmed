'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function WithdrawButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function go() {
    setBusy(true);
    setMsg('');
    setErr('');
    const res = await fetch('/api/bachs/payout', { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(j.error || 'Payout failed');
    setMsg(`₦${((j.amountKobo ?? 0) / 100).toLocaleString('en-NG')} is on its way to your bank.`);
    router.refresh();
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <button className="btn" onClick={go} disabled={busy || disabled}>
        {busy ? 'Sending…' : 'Send to my bank now'}
      </button>
      {msg && <div className="ok small">{msg}</div>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

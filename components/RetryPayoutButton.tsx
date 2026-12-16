'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function RetryPayoutButton({ sellerId, name }: { sellerId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const router = useRouter();
  async function go() {
    if (!confirm(`Pay ${name}'s available balance to their own bank now?`)) return;
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/admin/payout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sellerId }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(j.error || 'Could not start payout');
    setMsg(`Started: ₦${((j.amountKobo ?? 0) / 100).toLocaleString('en-NG')} · ${j.status}`);
    router.refresh();
  }
  return (
    <span className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
      <button className="btn ghost small" onClick={go} disabled={busy}>{busy ? 'Starting…' : 'Retry payout'}</button>
      {msg && <span className="small muted" style={{ maxWidth: 220, textAlign: 'right' }}>{msg}</span>}
    </span>
  );
}

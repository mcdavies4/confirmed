'use client';
import { useState } from 'react';

export default function DeleteAccountRequest({ email }: { email: string }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  async function send() {
    setBusy(true);
    setErr('');
    const res = await fetch('/api/account/delete-request', { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(j.error || 'Could not send. Email us instead.');
    setDone(true);
  }

  if (done) return <div className="ok">Request sent. We&rsquo;ve emailed {email} to confirm, and will finish within 30 days.</div>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p style={{ margin: 0 }}>Signed in as <b>{email}</b>.</p>
      <label className="row" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ width: 'auto' }} />
        <span className="small">I understand my account will be deleted and this can&rsquo;t be undone.</span>
      </label>
      <button className="btn" style={{ background: 'var(--red, #ef4444)', color: '#fff' }} disabled={!sure || busy} onClick={send}>
        {busy ? 'Sending…' : 'Delete my account'}
      </button>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

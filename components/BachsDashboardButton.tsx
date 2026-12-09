'use client';
import { useState } from 'react';

export default function BachsDashboardButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function openDashboard() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/bachs/dashboard-link', { method: 'POST' });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || 'Could not open Bachs account dashboard');
      window.location.href = json.url;
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <div className="stack" style={{ gap: 6 }}>
    <button className="btn ghost" disabled={busy} onClick={openDashboard}>{busy ? 'Opening Bachs…' : 'Manage bank destination in Bachs'}</button>
    {error && <div className="error">{error}</div>}
  </div>;
}

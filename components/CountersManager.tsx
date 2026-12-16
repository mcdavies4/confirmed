'use client';
import { useState } from 'react';
import { timeLagos } from '@/lib/format';
import QR from '@/components/QR';

export type CounterItem = {
  id: string;
  name: string;
  pair_code: string | null;
  pair_expires_at: string | null;
  paired_at: string | null;
  last_seen: string | null;
  active: boolean;
};

function status(c: CounterItem) {
  if (!c.paired_at) return 'waiting to pair';
  if (c.last_seen && Date.now() - Date.parse(c.last_seen) < 3 * 60_000) return 'online';
  return c.last_seen ? `last seen ${timeLagos(c.last_seen)}` : 'paired';
}

export default function CountersManager({ initial }: { initial: CounterItem[] }) {
  const [counters, setCounters] = useState(initial);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add() {
    setBusy(true);
    setError('');
    const res = await fetch('/api/counters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not add');
    setCounters((cs) => [...cs, j.counter]);
    setName('');
  }

  async function newCode(id: string) {
    if (!confirm('Get a new pairing code? The current device on this counter will be unpaired.')) return;
    const res = await fetch(`/api/counters/${id}`, { method: 'POST' });
    const j = await res.json();
    if (res.ok) setCounters((cs) => cs.map((c) => (c.id === id ? j.counter : c)));
  }

  async function remove(id: string) {
    if (!confirm('Remove this counter screen?')) return;
    await fetch(`/api/counters/${id}`, { method: 'DELETE' });
    setCounters((cs) => cs.filter((c) => c.id !== id));
  }

  return (
    <div className="card stack">
      <div>
        <div style={{ fontWeight: 800 }}>🖥️ Counter screens</div>
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          Any spare Android phone or tablet facing the customer. It shows the amount, account number and QR, then turns green
          and speaks when paid. Cashiers can&rsquo;t change what it shows.
        </p>
      </div>

      {counters.length > 0 && (
        <div className="list">
          {counters.map((c) => {
            const codeLive = c.pair_code && c.pair_expires_at && Date.parse(c.pair_expires_at) > Date.now();
            return (
              <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{c.name}</div>
                  <div className="small muted">{status(c)}</div>
                  {codeLive && (
                    <div className="pair-code">
                      <span className="small muted">On the counter phone, open the camera and scan:</span>
                      <QR path={`/counter?code=${encodeURIComponent(c.pair_code!)}`} size={170} />
                      <span className="small muted">Camera won&rsquo;t scan? Open <b>konfam.xyz/counter</b> and type</span>
                      <div className="shop-code" style={{ fontSize: 34 }}>{c.pair_code}</div>
                      <span className="small muted">Expires {timeLagos(c.pair_expires_at!)}</span>
                    </div>
                  )}
                </div>
                <div className="stack" style={{ gap: 6, flexShrink: 0 }}>
                  {!codeLive && (
                    <button className="btn ghost small" onClick={() => newCode(c.id)}>{c.paired_at ? 'Re-pair' : 'New code'}</button>
                  )}
                  <button className="btn ghost small" onClick={() => remove(c.id)}>Remove</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="row" style={{ gap: 8 }}>
        <input placeholder="Name e.g. Bar till" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" style={{ width: 'auto', whiteSpace: 'nowrap' }} disabled={busy} onClick={add}>
          {busy ? '…' : 'Add counter screen'}
        </button>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
}

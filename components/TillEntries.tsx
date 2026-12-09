'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { naira, timeLagos } from '@/lib/format';

type Entry = { id: string; kind: 'cash' | 'pos'; amount_kobo: number; note: string | null; created_at: string; created_by_name: string | null };

export default function TillEntries({ entries, isOwner }: { entries: Entry[]; isOwner: boolean }) {
  const router = useRouter();
  const [error, setError] = useState('');
  if (!entries.length) return null;
  const cash = entries.filter((e) => e.kind === 'cash').reduce((t, e) => t + e.amount_kobo, 0);
  const pos = entries.filter((e) => e.kind === 'pos').reduce((t, e) => t + e.amount_kobo, 0);

  async function undo(id: string) {
    if (!confirm('Remove this entry?')) return;
    setError('');
    const res = await fetch(`/api/till/${id}`, { method: 'DELETE' });
    if (!res.ok) setError((await res.json()).error || 'Could not remove');
    else router.refresh();
  }

  return (
    <div className="card">
      <div className="row small" style={{ marginBottom: 4 }}>
        <span className="muted">{isOwner ? 'Cash & POS today (all staff)' : 'Your cash & POS today'}</span>
        <span>Cash <b>{naira(cash)}</b> · POS <b>{naira(pos)}</b></span>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="list">
        {entries.slice(0, 30).map((e) => (
          <div key={e.id} className="list-item">
            <div>
              <div style={{ fontWeight: 700 }}>{naira(e.amount_kobo)}</div>
              <div className="small muted">
                {timeLagos(e.created_at)}
                {isOwner && e.created_by_name ? ` · ${e.created_by_name}` : ''}
                {e.note ? ` · ${e.note}` : ''}
              </div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className={`tag ${e.kind === 'cash' ? 'cashtag' : 'postag'}`}>{e.kind}</span>
              <button className="btn ghost small" onClick={() => undo(e.id)} aria-label="Remove entry">✕</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

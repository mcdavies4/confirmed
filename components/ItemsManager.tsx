'use client';
import { useState } from 'react';
import { naira } from '@/lib/format';

type Item = { id: string; name: string; price_kobo: number; active: boolean; sort: number };

export default function ItemsManager({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, price: Number(price) }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not add');
    setItems((xs) => [...xs, j.item]);
    setName('');
    setPrice('');
  }

  async function patch(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    if (res.ok) setItems((xs) => xs.map((x) => (x.id === id ? j.item : x)));
    else setError(j.error || 'Could not update');
  }

  return (
    <>
      <form className="card stack" onSubmit={add}>
        <div style={{ fontWeight: 700 }}>Add a quick-sale item</div>
        <input placeholder="Name e.g. Hennessy VS" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <input
          inputMode="numeric"
          placeholder="Price e.g. ₦45,000"
          required
          value={price ? `₦${Number(price).toLocaleString('en-NG')}` : ''}
          onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
        />
        {error && <div className="error">{error}</div>}
        <button className="btn" disabled={busy || !name.trim() || Number(price) < 100}>{busy ? 'Adding…' : 'Add item'}</button>
        <p className="small muted" style={{ margin: 0 }}>
          Cashiers tap items instead of typing amounts. Prices are checked on our server, so they can&rsquo;t be changed at the till.
        </p>
      </form>

      <div className="card">
        <div className="small muted" style={{ marginBottom: 4 }}>Your items</div>
        {items.length === 0 ? (
          <p className="small muted" style={{ margin: '8px 0' }}>No items yet. Add your best sellers first.</p>
        ) : (
          <div className="list">
            {items.map((i) => (
              <div key={i.id} className="list-item">
                <div style={{ opacity: i.active ? 1 : 0.45, minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{i.name}</div>
                  {editing === i.id ? (
                    <div className="row" style={{ gap: 6, marginTop: 6 }}>
                      <input
                        inputMode="numeric"
                        style={{ padding: '8px 10px', fontSize: 15 }}
                        value={editPrice ? `₦${Number(editPrice).toLocaleString('en-NG')}` : ''}
                        onChange={(e) => setEditPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
                      />
                      <button
                        className="btn small"
                        style={{ width: 'auto' }}
                        onClick={async () => { await patch(i.id, { price: Number(editPrice) }); setEditing(null); }}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="small muted">{naira(i.price_kobo)}{i.active ? '' : ' · hidden'}</div>
                  )}
                </div>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {editing !== i.id && (
                    <button className="btn ghost small" onClick={() => { setEditing(i.id); setEditPrice(String(i.price_kobo / 100)); }}>
                      Price
                    </button>
                  )}
                  <button className="btn ghost small" onClick={() => patch(i.id, { active: !i.active })}>
                    {i.active ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

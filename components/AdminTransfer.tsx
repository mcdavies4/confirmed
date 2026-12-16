'use client';
import { useState } from 'react';

type Shop = { id: string; name: string; account: string };

/** Send naira from Konfam's Bachs balance to a shop. Asks to confirm; one key per send so a double tap can't pay twice. */
export default function AdminTransfer({ shops }: { shops: Shop[] }) {
  const [shopId, setShopId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [key, setKey] = useState(() => crypto.randomUUID());

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const shop = shops.find((s) => s.id === shopId);
    const n = Number(amount);
    if (!shop || !(n > 0)) return setMsg({ ok: false, text: 'Pick a shop and an amount.' });
    if (!confirm(`Send ₦${n.toLocaleString('en-NG')} from Konfam's Bachs balance to ${shop.name} (${shop.account})?\n\nThis moves real money.`)) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch('/api/admin/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sellerId: shop.id, amount: n, note, key }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: j.error || 'Could not send' });
    setMsg({ ok: true, text: `Sent ₦${n.toLocaleString('en-NG')} to ${shop.name} · ${j.status}${j.id ? ` · ${j.id}` : ''}` });
    setAmount('');
    setNote('');
    setKey(crypto.randomUUID());
  }

  return (
    <form className="card stack" style={{ gap: 10 }} onSubmit={send}>
      <div>
        <b>Send money to a shop</b>
        <div className="small muted">From Konfam&rsquo;s Bachs balance to the shop&rsquo;s Bachs balance. No fee.</div>
      </div>
      <label className="sr-only" htmlFor="at-shop">Shop</label>
      <select id="at-shop" value={shopId} onChange={(e) => setShopId(e.target.value)} required>
        <option value="">Choose a shop</option>
        {shops.map((s) => (
          <option key={s.id} value={s.id}>{s.name} · {s.account}</option>
        ))}
      </select>
      <label className="sr-only" htmlFor="at-amt">Amount in naira</label>
      <input id="at-amt" inputMode="decimal" placeholder="Amount, e.g. 196" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} required />
      <label className="sr-only" htmlFor="at-note">Note</label>
      <input id="at-note" placeholder="Note (optional), e.g. Returning swept money" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
      {msg && <div className={msg.ok ? 'ok' : 'error'}>{msg.text}</div>}
    </form>
  );
}

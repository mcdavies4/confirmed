'use client';
import { useState } from 'react';
import QR from '@/components/QR';

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  user_id: string | null;
  invited_at: string;
  joined_at: string | null;
};

export default function StaffManager({ initial, shopName = '' }: { initial: StaffMember[]; shopName?: string }) {
  const [staff, setStaff] = useState(initial);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shared, setShared] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<StaffMember | null>(null);
  const joinPath = (m: StaffMember) => `/login?email=${encodeURIComponent(m.email)}${shopName ? `&shop=${encodeURIComponent(shopName)}` : ''}`;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not add');
    setStaff((s) => [...s, j.staff]);
    setQrFor(j.staff);
    setName('');
    setEmail('');
  }

  async function toggle(member: StaffMember) {
    const res = await fetch(`/api/staff/${member.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !member.active }),
    });
    const j = await res.json();
    if (res.ok) setStaff((s) => s.map((x) => (x.id === member.id ? j.staff : x)));
    else setError(j.error || 'Could not update');
  }

  async function invite(member: StaffMember) {
    const url = `${window.location.origin}${joinPath(member)}`;
    const text = `Hi ${member.name}, you've been added as a cashier on Konfam. Open ${url} on your phone and sign in with ${member.email}.`;
    if (navigator.share) await navigator.share({ title: 'Konfam', text }).catch(() => {});
    else await navigator.clipboard?.writeText(text).catch(() => {});
    setShared(member.id);
    setTimeout(() => setShared(null), 2000);
  }

  return (
    <>
      <form className="card stack" onSubmit={add}>
        <div style={{ fontWeight: 700 }}>Add a cashier</div>
        <input placeholder="Name e.g. Aisha" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <input
          type="email"
          placeholder="Their email"
          required
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error && <div className="error">{error}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Adding…' : 'Add cashier'}</button>
        <p className="small muted" style={{ margin: 0 }}>
          They sign in at this site with that email. No password, no access to your bank app.
        </p>
      </form>

      {qrFor && (
        <div className="card stack" style={{ alignItems: 'center', textAlign: 'center' }}>
          <b>{qrFor.name}: scan this with your phone camera</b>
          <QR path={joinPath(qrFor)} size={200} />
          <span className="small muted">It opens Konfam with {qrFor.email} filled in. They tap Continue and type the code from their email.</span>
          <button className="btn ghost small" onClick={() => setQrFor(null)}>Done</button>
        </div>
      )}

      <div className="card">
        <div className="small muted" style={{ marginBottom: 4 }}>Your staff</div>
        {staff.length === 0 ? (
          <p className="small muted" style={{ margin: '8px 0' }}>No cashiers yet.</p>
        ) : (
          <div className="list">
            {staff.map((s) => (
              <div key={s.id} className="list-item">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, opacity: s.active ? 1 : 0.5 }}>{s.name}</div>
                  <div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {s.email} · {!s.active ? 'access off' : s.user_id ? 'active' : 'invited — not signed in yet'}
                  </div>
                </div>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!s.user_id && s.active && (
                    <button className="btn ghost small" onClick={() => setQrFor(s)}>QR</button>
                  )}
                  {!s.user_id && s.active && (
                    <button className="btn ghost small" onClick={() => invite(s)}>
                      {shared === s.id ? 'Copied ✓' : 'Send invite'}
                    </button>
                  )}
                  <button className="btn ghost small" onClick={() => toggle(s)}>
                    {s.active ? 'Turn off' : 'Turn on'}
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

'use client';
import { useState } from 'react';

export default function BachsConnectCard({
  businessName,
  connected,
  bankStatus,
  payoutsStatus,
  cardStatus,
  contactEmail,
}: {
  businessName: string;
  connected: boolean;
  bankStatus: string | null;
  payoutsStatus: string | null;
  cardStatus: string | null;
  contactEmail: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entityType, setEntityType] = useState<'individual' | 'company'>('individual');
  const [email, setEmail] = useState(contactEmail);

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessName, entityType, contactEmail: email }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || 'Could not open Bachs onboarding');
      window.location.href = json.url;
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  }

  return (
    <section className="card stack">
      <div className="row"><b>Bachs payment connection</b><span className={`tag ${connected && bankStatus === 'active' && payoutsStatus === 'active' ? 'paid' : 'pending'}`}>{connected ? bankStatus ?? 'pending' : 'not connected'}</span></div>
      {connected ? (
        <>
          <div className="small muted">Bank transfer: <b>{bankStatus ?? 'pending'}</b> · Card: <b>{cardStatus ?? 'pending'}</b> · Payouts: <b>{payoutsStatus ?? 'pending'}</b></div>
          {bankStatus !== 'active' || payoutsStatus !== 'active' ? <a className="btn" href="/onboarding/bachs/refresh">Continue / refresh Bachs verification</a> : <p className="small muted">Your merchant account is connected for bank transfers and payouts. Card checkout appears automatically if Bachs activates card collection.</p>}
        </>
      ) : (
        <>
          <p className="small muted">Connect a Bachs merchant account to accept verified bank-transfer checkouts and receive payouts directly to your approved bank destination.</p>
          <div><label htmlFor="bachs-email">Business owner email for Bachs</label><input id="bachs-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label htmlFor="bachs-entity">Account type</label><select id="bachs-entity" value={entityType} onChange={(e) => setEntityType(e.target.value as 'individual' | 'company')}><option value="individual">Individual / sole proprietor</option><option value="company">Registered company</option></select></div>
          <button className="btn" disabled={busy} onClick={connect}>{busy ? 'Opening Bachs…' : 'Connect Bachs'}</button>
        </>
      )}
      {error && <div className="error">{error}</div>}
    </section>
  );
}

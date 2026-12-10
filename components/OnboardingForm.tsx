'use client';
import { useState } from 'react';

type Props = { existingBusinessName?: string; existingEntityType?: 'individual' | 'company'; existingEmail?: string };

export default function OnboardingForm({ existingBusinessName = '', existingEntityType = 'individual', existingEmail = '' }: Props) {
  const [businessName, setBusinessName] = useState(existingBusinessName);
  const [entityType, setEntityType] = useState<'individual' | 'company'>(existingEntityType);
  const [contactEmail, setContactEmail] = useState(existingEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessName, entityType, contactEmail }),
      });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j.error || 'Could not start Bachs onboarding');
      window.location.href = j.url;
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div>
        <label htmlFor="biz">Business name</label>
        <input id="biz" required maxLength={60} placeholder="e.g. Mama Ngozi Provisions" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="contactEmail">Business owner email for Bachs</label>
        <input id="contactEmail" type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="owner@example.com" />
      </div>
      <div>
        <label htmlFor="entity">Business / account type</label>
        <select id="entity" value={entityType} onChange={(e) => setEntityType(e.target.value as 'individual' | 'company')}>
          <option value="individual">Individual / sole proprietor</option>
          <option value="company">Registered company</option>
        </select>
      </div>
      <div className="small muted">Bachs verifies the payout details for your business. We request only the recipient capabilities needed to receive your sales and withdraw to your bank. You do not need to create a separate Bachs account.</div>
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy || !businessName.trim()}>{busy ? 'Connecting to Bachs…' : 'Continue to secure payout setup'}</button>
    </form>
  );
}

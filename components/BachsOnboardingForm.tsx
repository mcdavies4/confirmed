'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** New shops: name + type here; BVN/ID check and payout bank happen on Bachs's secure page. */
export default function BachsOnboardingForm() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [entityType, setEntityType] = useState<'individual' | 'company'>('individual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/onboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessName, entityType }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(j.error || 'Something went wrong');
    }
    if (j.url) window.location.href = j.url;
    else {
      router.replace('/dashboard');
      router.refresh();
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div>
        <label htmlFor="biz">Business name</label>
        <input
          id="biz"
          required
          maxLength={60}
          placeholder="e.g. Mama Ngozi Provisions"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="type">Business type</label>
        <select id="type" value={entityType} onChange={(e) => setEntityType(e.target.value as 'individual' | 'company')}>
          <option value="individual">Sole trader / business name (BVN)</option>
          <option value="company">Registered company (RC number)</option>
        </select>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Next you&rsquo;ll go to <b>Bachs</b>, our licensed payment partner, to confirm who you are (BVN and a quick ID check) and
        choose the bank account your money is paid into. It takes about 3 minutes.
      </p>
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy || !businessName.trim()}>
        {busy ? 'Opening Bachs…' : 'Continue to verification'}
      </button>
    </form>
  );
}

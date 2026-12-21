'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

/** New shops: name + type here; BVN/ID check and payout bank happen on Bachs's secure page. */
export default function BachsOnboardingForm() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [entityType, setEntityType] = useState<'individual' | 'company'>('individual');
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [filter, setFilter] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/bachs/banks').then((r) => r.json()).then((j) => setBanks(j.banks ?? [])).catch(() => null);
  }, []);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? banks.filter((b) => b.name.toLowerCase().includes(f)) : banks;
  }, [banks, filter]);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/onboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessName, entityType, bankCode, accountNumber }),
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
        <label>Who is collecting the money?</label>
        <div className="seg" role="radiogroup" style={{ marginTop: 6 }}>
          <button type="button" role="radio" aria-checked={entityType === 'individual'} className={entityType === 'individual' ? 'on' : ''} onClick={() => setEntityType('individual')}>
            Just me
          </button>
          <button type="button" role="radio" aria-checked={entityType === 'company'} className={entityType === 'company' ? 'on' : ''} onClick={() => setEntityType('company')}>
            Registered company
          </button>
        </div>
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {entityType === 'individual'
            ? 'For individuals, traders, freelancers and small shops. No CAC needed: you verify with your BVN, NIN and a selfie.'
            : 'For companies with an RC number. Bachs will also ask for your CAC documents and the owners’ IDs.'}
        </p>
      </div>
      <div>
        <label htmlFor="biz">{entityType === 'individual' ? 'Your name or trading name' : 'Company name'}</label>
        <input
          id="biz"
          required
          maxLength={60}
          placeholder={entityType === 'individual' ? 'e.g. Chidi Okafor or Chidi’s Phones' : 'e.g. Mama Ngozi Provisions Ltd'}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
        />
        <p className="small muted" style={{ margin: '4px 0 0' }}>This is the name your customers see when they pay.</p>
      </div>
      <div>
        <label htmlFor="bank">Bank your money is paid into</label>
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          {entityType === 'individual'
            ? 'Must be an account in your own name (the name on your BVN).'
            : 'Must be the company’s own account.'}
        </p>
        <input placeholder="Search — OPay, Moniepoint, GTBank…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select id="bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)} style={{ marginTop: 6 }}>
          <option value="">{banks.length ? 'Choose bank' : 'Loading banks…'}</option>
          {shown.map((b) => (
            <option key={b.code} value={b.code}>{b.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="acct">Account number</label>
        <input
          id="acct"
          inputMode="numeric"
          placeholder="10 digits"
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
        />
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Next, <b>Bachs</b>, our licensed payment partner, asks for your BVN, NIN and a quick ID check with a selfie (about 3 minutes).
        Then a person at Bachs reviews it. There&rsquo;s no fixed time, so <b>we&rsquo;ll email you the moment you&rsquo;re
        approved</b>. You can set up your bank, cashiers and counter while you wait.
      </p>
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy || !businessName.trim() || !bankCode || accountNumber.length !== 10}>
        {busy ? 'Opening Bachs…' : 'Continue to verification'}
      </button>
    </form>
  );
}

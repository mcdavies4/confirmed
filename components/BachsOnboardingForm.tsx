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
      <div>
        <label htmlFor="bank">Bank your money is paid into</label>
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
        Next, <b>Bachs</b>, our licensed payment partner, asks for your BVN and a quick ID check (about 3 minutes to fill in).
        Then a person at Bachs reviews your business. There&rsquo;s no fixed time, so <b>we&rsquo;ll email you the moment you&rsquo;re
        approved</b>. You can set up your bank, cashiers and counter while you wait.
      </p>
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy || !businessName.trim() || !bankCode || accountNumber.length !== 10}>
        {busy ? 'Opening Bachs…' : 'Continue to verification'}
      </button>
    </form>
  );
}

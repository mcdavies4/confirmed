'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type Bank = { name: string; code: string };

export default function OnboardingForm() {
  const router = useRouter();
  const [banks, setBanks] = useState<Bank[]>([]);
  const [businessName, setBusinessName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolving, setResolving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/banks')
      .then((r) => r.json())
      .then((j) => (j.banks ? setBanks(j.banks) : setError(j.error || 'Could not load banks')))
      .catch(() => setError('Could not load banks'));
  }, []);

  useEffect(() => {
    setAccountName('');
    if (accountNumber.length !== 10 || !bankCode) return;
    let cancelled = false;
    setResolving(true);
    setError('');
    fetch(`/api/resolve?account_number=${accountNumber}&bank_code=${bankCode}`)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        if (j.account_name) setAccountName(j.account_name);
        else setError(j.error || 'Account not found. Check the number and bank.');
      })
      .catch(() => !cancelled && setError('Could not check account'))
      .finally(() => !cancelled && setResolving(false));
    return () => {
      cancelled = true;
    };
  }, [accountNumber, bankCode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/onboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessName, bankCode, accountNumber }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Something went wrong');
    router.replace('/dashboard');
    router.refresh();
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
        <label htmlFor="bank">Your bank</label>
        <select id="bank" required value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
          <option value="">{banks.length ? 'Choose bank' : 'Loading banks…'}</option>
          {banks.map((b) => (
            <option key={b.code} value={b.code}>{b.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="acct">Account number</label>
        <input
          id="acct"
          required
          inputMode="numeric"
          pattern="\d{10}"
          maxLength={10}
          placeholder="10 digits"
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
        />
        {resolving && <p className="small muted" style={{ margin: '6px 0 0' }}>Checking account…</p>}
        {accountName && <p className="ok" style={{ margin: '6px 0 0' }}>✓ {accountName}</p>}
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy || !accountName || !businessName.trim()}>
        {busy ? 'Setting up…' : 'Save and continue'}
      </button>
    </form>
  );
}

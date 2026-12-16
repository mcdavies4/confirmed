'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type Bank = { code: string; name: string };

/** Shop owner adds or changes their payout bank without leaving Konfam. */
export default function PayoutBankForm({ current }: { current: { bank: string | null; last4: string | null; name: string | null; status: string | null } | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(!current?.bank);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [filter, setFilter] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [acct, setAcct] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    if (!open || banks.length) return;
    fetch('/api/bachs/banks')
      .then((r) => r.json())
      .then((j) => (j.banks?.length ? setBanks(j.banks) : setErr(j.error || 'Could not load banks')))
      .catch(() => setErr('Could not load banks'));
  }, [open, banks.length]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? banks.filter((b) => b.name.toLowerCase().includes(f)) : banks;
  }, [banks, filter]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setOk('');
    const res = await fetch('/api/bachs/payout-bank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bankCode, accountNumber: acct }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(j.error || 'Could not save');
    const d = j.destination ?? {};
    setOk(`Saved: ${d.account_name ?? ''} · ${d.bank_name ?? ''}${d.usable ? '' : ' — Bachs is checking it. We’ll let you know when it’s approved.'}`);
    setOpen(false);
    router.refresh();
  }

  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div className="row">
        <div>
          <div className="small muted">Payout bank</div>
          {current?.bank ? (
            <b>
              {current.name ?? ''} · {current.bank} ••{current.last4 ?? ''}
              {current.status && current.status !== 'active' && current.status !== 'verified' && (
                <span className="tag pending" style={{ marginLeft: 6 }}>{current.status.replace(/_/g, ' ')}</span>
              )}
            </b>
          ) : (
            <b>Not set yet</b>
          )}
        </div>
        {!open && <button className="btn ghost small" onClick={() => setOpen(true)}>Change</button>}
      </div>

      {open && (
        <form className="stack" onSubmit={save} style={{ gap: 8 }}>
          <input placeholder="Search bank — e.g. OPay, Moniepoint, GTBank" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <select required value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
            <option value="">{banks.length ? `Choose bank (${shown.length})` : 'Loading banks…'}</option>
            {shown.map((b) => (
              <option key={b.code} value={b.code}>{b.name}</option>
            ))}
          </select>
          <input
            inputMode="numeric"
            placeholder="10-digit account number"
            value={acct}
            onChange={(e) => setAcct(e.target.value.replace(/\D/g, '').slice(0, 10))}
          />
          <button className="btn" disabled={busy || !bankCode || acct.length !== 10}>{busy ? 'Checking with your bank…' : 'Save payout bank'}</button>
          <p className="small muted" style={{ margin: 0 }}>The account name must match your business or BVN name.</p>
        </form>
      )}
      {ok && <div className="ok small">{ok}</div>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

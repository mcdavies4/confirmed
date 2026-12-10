'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { announcePayment, audioReady, primeAudio } from '@/lib/sound';
import { naira, shortName } from '@/lib/format';
import { saidBillComplete, saidBillProgress, type VoiceLang } from '@/lib/voice';
import type { BillSummary, BillPart } from '@/lib/bills';
import QR from '@/components/QR';
import { ShopStrip, type ShopIdentity } from '@/components/SaleScreen';

export default function BillScreen({
  initial,
  shop,
  allowSimulate,
  voice = 'en',
}: {
  initial: BillSummary;
  shop: ShopIdentity;
  allowSimulate: boolean;
  voice?: VoiceLang;
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [share, setShare] = useState('');
  const [active, setActive] = useState<BillPart | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const seen = useRef(new Set(initial.parts.filter((p) => p.status === 'paid').map((p) => p.id)));
  const doneAnnounced = useRef(initial.bill.status === 'paid');
  const billId = initial.bill.id;
  const open = s.bill.status === 'open';

  useEffect(() => setSoundOn(audioReady()), []);

  async function refresh(verify = false) {
    try {
      const r = await fetch(`/api/bills/${billId}${verify ? '?verify=1' : ''}`, { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j.summary) setS(j.summary);
      }
    } catch {
      /* offline */
    }
  }

  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    const ch = supabase
      .channel(`bill-${billId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales', filter: `bill_id=eq.${billId}` }, () => refresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bills', filter: `id=eq.${billId}` }, () => refresh())
      .subscribe();
    let tick = 0;
    const poll = setInterval(() => refresh(++tick % 5 === 0), 4000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billId, open]);

  // Speak each new payment, then the completion.
  useEffect(() => {
    const newly = s.parts.filter((p) => p.status === 'paid' && !seen.current.has(p.id));
    newly.forEach((p) => seen.current.add(p.id));
    if (s.bill.status === 'paid' && !doneAnnounced.current) {
      doneAnnounced.current = true;
      announcePayment(saidBillComplete(s.bill.total_kobo, voice));
    } else if (newly.length) {
      const p = newly[newly.length - 1];
      announcePayment(saidBillProgress(p.paid_amount_kobo ?? p.amount_kobo, p.payer_name, s.remainingKobo, voice));
    }
    if (active) {
      const a = s.parts.find((p) => p.id === active.id);
      if (a && a.status !== 'pending') setActive(null);
    }
  }, [s, active, voice]);

  async function addPayer(amountNaira: number) {
    primeAudio();
    setBusy(true);
    setError('');
    const res = await fetch(`/api/bills/${billId}/parts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountNaira }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error || 'Could not add payer');
    setActive(j.part);
    setShare('');
    refresh();
  }

  async function cancel() {
    if (!confirm('Cancel this bill? Shares already paid stay paid.')) return;
    await fetch(`/api/bills/${billId}/cancel`, { method: 'POST' });
    refresh();
  }

  const pctPaid = Math.min(100, (s.paidKobo / s.bill.total_kobo) * 100);
  const pctPending = Math.min(100 - pctPaid, (s.pendingKobo / s.bill.total_kobo) * 100);
  const openNaira = s.openKobo / 100;
  const splitN = (n: number) => Math.min(openNaira, Math.ceil(s.bill.total_kobo / 100 / n));

  if (s.bill.status === 'paid') {
    return (
      <div className="paid-screen">
        <div className="tick">✓</div>
        <div style={{ fontSize: 22, fontWeight: 800 }}>BILL COMPLETE</div>
        <div className="big">{naira(s.paidKobo)}</div>
        <div style={{ fontSize: 18, fontWeight: 700 }}>
          {s.parts.filter((p) => p.status === 'paid').length} payers · {shop.businessName} · code {shop.code}
        </div>
        {s.bill.note && <div style={{ opacity: 0.85 }}>{s.bill.note}</div>}
        <button className="btn" style={{ marginTop: 16 }} onClick={() => { router.push('/dashboard'); router.refresh(); }}>
          New sale
        </button>
      </div>
    );
  }

  return (
    <main className="wrap stack">
      <div className="row">
        <Link href="/dashboard" className="btn ghost small">← Back</Link>
        {open ? (
          <span className="pill wait"><span className="pulse" /> Split bill open</span>
        ) : (
          <span className="pill dead">Cancelled</span>
        )}
      </div>

      {!soundOn && open && (
        <div className="sound-banner" onClick={() => { primeAudio(); setSoundOn(true); }}>
          🔊 Tap here to turn on the voice alert
        </div>
      )}

      <ShopStrip shop={shop} />

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row">
          <div>
            <div className="small muted">Bill total</div>
            <div className="total">{naira(s.bill.total_kobo)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="small muted">Still to pay</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--amber)' }}>{naira(s.remainingKobo)}</div>
          </div>
        </div>
        <div className="progress">
          <span className="p-paid" style={{ width: `${pctPaid}%` }} />
          <span className="p-pend" style={{ width: `${pctPending}%` }} />
        </div>
        <div className="small muted">
          {naira(s.paidKobo)} paid{s.pendingKobo ? ` · ${naira(s.pendingKobo)} being paid now` : ''}
          {s.bill.note ? ` · ${s.bill.note}` : ''}
        </div>
      </div>

      {open && (
        <div className="card center stack" style={{ alignItems: 'center' }}>
          <div style={{ fontWeight: 800 }}>Everyone scans to pay their own share</div>
          <QR path={`/b/${billId}`} size={200} label="Each person types what they're paying and gets their own account number." />
          <button
            className="btn ghost small"
            onClick={async () => {
              const url = `${window.location.origin}/b/${billId}`;
              if (navigator.share) await navigator.share({ title: 'Pay your share', url }).catch(() => {});
              else await navigator.clipboard?.writeText(url).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Link copied ✓' : 'Share link'}
          </button>
        </div>
      )}

      {active && (
        <div className="card pay-box" style={{ borderColor: 'var(--amber)' }}>
          <div className="muted small">This payer should {active.pay_account_number ? 'transfer' : 'pay'} exactly</div>
          <div className="pay-amount">{naira(active.pay_amount_kobo ?? active.amount_kobo)}</div>
          {active.pay_account_number ? (
            <>
              <div className="bank">{active.pay_bank}</div>
              <div className="acct">{active.pay_account_number.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}</div>
              <div className="muted">{active.pay_account_name}</div>
            </>
          ) : (
            <div className="muted">They scan the bill code to pay their share.</div>
          )}
          {allowSimulate && (
            <button
              className="btn ghost small"
              style={{ marginTop: 10 }}
              onClick={async () => { primeAudio(); await fetch(`/api/sales/${active.id}/simulate`, { method: 'POST' }); refresh(); }}
            >
              Simulate this share paid (test mode)
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="card stack" style={{ gap: 10 }}>
          <div style={{ fontWeight: 700 }}>Or take a share on this phone</div>
          <div className="quick">
            {[2, 3, 4, 5].map((n) => (
              <button type="button" key={n} disabled={busy || splitN(n) < 100} onClick={() => setShare(String(splitN(n)))}>
                ÷{n}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <input
              inputMode="numeric"
              placeholder={openNaira ? `Up to ₦${openNaira.toLocaleString('en-NG')}` : 'Nothing left to assign'}
              value={share ? `₦${Number(share).toLocaleString('en-NG')}` : ''}
              onChange={(e) => setShare(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
            />
            <button
              className="btn"
              style={{ width: 'auto', whiteSpace: 'nowrap' }}
              disabled={busy || !openNaira}
              onClick={() => addPayer(Number(share) || openNaira)}
            >
              {busy ? '…' : share ? 'Add payer' : 'Rest'}
            </button>
          </div>
          {error && <div className="error">{error}</div>}
        </div>
      )}

      {s.parts.length > 0 && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 4 }}>Payers</div>
          <div className="list">
            {s.parts.map((p) => (
              <div key={p.id} className="list-item" onClick={() => p.status === 'pending' && setActive(p)} style={{ cursor: p.status === 'pending' ? 'pointer' : 'default' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{naira(p.paid_amount_kobo ?? p.amount_kobo)}</div>
                  <div className="small muted">
                    {p.payer_name ? shortName(p.payer_name) : p.status === 'pending' ? `Waiting · tap to show account` : '—'}
                  </div>
                </div>
                <span className={`tag ${p.status}`}>{p.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="small muted center" style={{ margin: 0 }}>
        Don&rsquo;t let the table leave until this screen says <b>Bill complete</b>.
      </p>
      {open && (
        <button className="btn ghost small" style={{ alignSelf: 'center' }} onClick={cancel}>Cancel bill</button>
      )}
    </main>
  );
}

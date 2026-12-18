'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { announcePayment, audioReady, primeAudio } from '@/lib/sound';
import { naira, shortName, type Sale, amountToSend } from '@/lib/format';
import QR from '@/components/QR';
import { saidReceived, type VoiceLang } from '@/lib/voice';

export type ShopIdentity = { businessName: string; code: string; settleName: string; settleBank: string; last4: string };

export function ShopStrip({ shop }: { shop: ShopIdentity }) {
  return (
    <div className="shop-strip">
      <div>
        <div className="small muted">Shop code</div>
        <div className="shop-code">{shop.code}</div>
      </div>
      <div style={{ textAlign: 'right', minWidth: 0 }}>
        <div className="small muted">Settles to</div>
        <div style={{ fontWeight: 800 }}>{shop.settleName}</div>
        <div className="small muted">{shop.settleBank} ••{shop.last4}</div>
      </div>
    </div>
  );
}

export default function SaleScreen({
  initial,
  shop,
  allowSimulate,
  voice = 'en',
}: {
  initial: Sale;
  shop: ShopIdentity;
  allowSimulate: boolean;
  voice?: VoiceLang;
}) {
  const router = useRouter();
  const [sale, setSale] = useState<Sale>(initial);
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const announced = useRef(initial.status === 'paid');

  useEffect(() => setSoundOn(audioReady()), []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Live updates (Supabase Realtime) with a polling fallback for weak networks.
  useEffect(() => {
    if (sale.status !== 'pending') return;
    const supabase = createClient();
    const channel = supabase
      .channel(`sale-${sale.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sales', filter: `id=eq.${sale.id}` },
        (payload) => setSale((s) => ({ ...s, ...(payload.new as Partial<Sale>) }))
      )
      .subscribe();

    let tick = 0;
    const check = async () => {
      tick++;
      try {
        const r = await fetch(`/api/sales/${sale.id}${tick % 6 === 0 ? '?verify=1' : ''}`, { cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          setSale((s) => ({ ...s, ...j.sale }));
        }
      } catch {
        /* offline — keep waiting */
      }
    };
    const poll = setInterval(check, 1500);
    // Phone woken or app reopened: check at once instead of waiting for the next tick.
    const onShow = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onShow);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [sale.id, sale.status]);

  useEffect(() => {
    if (sale.status === 'paid' && !announced.current) {
      announced.current = true;
      announcePayment(saidReceived(sale.paid_amount_kobo ?? sale.amount_kobo, sale.payer_name, voice));
    }
  }, [sale.status, sale.paid_amount_kobo, sale.amount_kobo, sale.payer_name, voice]);

  const expiresMs = sale.expires_at ? Date.parse(sale.expires_at) - now : 0;
  const rejected = sale.status === 'failed';
  const expired = rejected || sale.status === 'expired' || (sale.status === 'pending' && sale.expires_at !== null && expiresMs <= 0);
  const mm = Math.max(0, Math.floor(expiresMs / 60000));
  const ss = Math.max(0, Math.floor((expiresMs % 60000) / 1000));

  async function copy() {
    if (!sale.pay_account_number) return;
    await navigator.clipboard?.writeText(sale.pay_account_number).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function share() {
    const url = `${window.location.origin}/pay/${sale.id}`;
    const text = sale.pay_account_number
      ? `Pay ${naira(amountToSend(sale))} to ${sale.pay_bank} ${sale.pay_account_number} (${sale.pay_account_name})`
      : `Pay ${naira(amountToSend(sale))} to ${sale.pay_account_name ?? 'the shop'}`;
    if (navigator.share) await navigator.share({ title: 'Payment details', text, url }).catch(() => {});
    else await navigator.clipboard?.writeText(`${text}\n${url}`).catch(() => {});
  }

  async function simulate() {
    primeAudio();
    await fetch(`/api/sales/${sale.id}/simulate`, { method: 'POST' });
  }

  if (sale.status === 'paid') {
    return (
      <div className="paid-screen">
        <div className="tick">✓</div>
        <div style={{ fontSize: 22, fontWeight: 800 }}>PAYMENT CONFIRMED</div>
        <div className="big">{naira(sale.paid_amount_kobo ?? sale.amount_kobo)}</div>
        {sale.payer_name && (
          <div style={{ fontSize: 20, fontWeight: 700 }}>
            from {shortName(sale.payer_name)}
            {sale.payer_bank ? ` · ${sale.payer_bank}` : ''}
          </div>
        )}
        <div style={{ opacity: 0.85, fontSize: 15, fontWeight: 700 }}>
          {shop.businessName} · code {shop.code}
        </div>
        <div style={{ opacity: 0.8, fontSize: 14, marginBottom: 8 }}>Ref {sale.reference}</div>
        <div className="receipt-qr">
          <QR path={`/r/${sale.id}`} size={120} />
          <div style={{ fontWeight: 700, fontSize: 14, maxWidth: 150, textAlign: 'left' }}>Customer scans for their receipt</div>
        </div>
        <button
          className="btn ghost"
          onClick={async () => {
            const url = `${window.location.origin}/r/${sale.id}`;
            if (navigator.share) await navigator.share({ title: 'Payment receipt', url }).catch(() => {});
            else await navigator.clipboard?.writeText(url).catch(() => {});
          }}
        >
          Share receipt
        </button>
        <button
          className="btn"
          onClick={() => {
            router.push('/dashboard');
            router.refresh();
          }}
        >
          New sale
        </button>
        <button
          className="btn ghost"
          onClick={() => announcePayment(saidReceived(sale.paid_amount_kobo ?? sale.amount_kobo, sale.payer_name, voice))}
        >
          🔊 Say it again
        </button>
      </div>
    );
  }

  return (
    <main className="wrap stack">
      <div className="row">
        <Link href="/dashboard" className="btn ghost small">← Back</Link>
        {rejected ? (
          <span className="pill dead">Rejected</span>
        ) : expired ? (
          <span className="pill dead">Expired</span>
        ) : (
          <span className="pill wait"><span className="pulse" /> Waiting · {mm}:{ss.toString().padStart(2, '0')}</span>
        )}
      </div>

      {!soundOn && !expired && (
        <div
          className="sound-banner"
          onClick={() => {
            primeAudio();
            setSoundOn(true);
          }}
        >
          🔊 Tap here to turn on the voice alert
        </div>
      )}

      <ShopStrip shop={shop} />

      <div className="card pay-box">
        <div className="muted small">Customer should {sale.pay_account_number ? 'transfer' : 'pay'} exactly</div>
        <div className="pay-amount">{naira(amountToSend(sale))}</div>
        {sale.pay_account_number ? (
          <>
            <div className="muted small" style={{ marginTop: 14 }}>to</div>
            <div className="bank">{sale.pay_bank}</div>
            <div className="acct" onClick={copy} style={{ cursor: 'pointer' }}>
              {sale.pay_account_number.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}
            </div>
            <div className="muted">{sale.pay_account_name}</div>
          </>
        ) : (
          <div className="muted" style={{ marginTop: 14 }}>Customer scans the code below to get the account number or pay by card.</div>
        )}
        {sale.note && <div className="small muted" style={{ marginTop: 10 }}>“{sale.note}”</div>}
      </div>

      {rejected && (
        <div className="error">
          Payment rejected — the customer sent the wrong amount, or the bank blocked it. Ask the customer to check with their bank.
          Do <b>not</b> release goods. Create a new sale for the exact amount.
        </div>
      )}
      {expired ? (
        <Link href="/dashboard" className="btn">Create a new sale</Link>
      ) : (
        <>
          <div className="row" style={{ gap: 8 }}>
            {sale.pay_account_number && <button className="btn ghost" onClick={copy}>{copied ? 'Copied ✓' : 'Copy number'}</button>}
            <button className="btn ghost" onClick={share}>Share link</button>
          </div>
          <div className="card center stack" style={{ alignItems: 'center', gap: 8 }}>
            <QR path={`/pay/${sale.id}`} size={170} label="Customer scans to pay by transfer or card on their own phone." />
          </div>
          <p className="small muted center" style={{ margin: 0 }}>
            Don&rsquo;t release goods until this screen turns green and your phone speaks.
            <br />Screenshots and SMS alerts don&rsquo;t count.
          </p>
        </>
      )}

      {allowSimulate && !expired && (
        <button className="btn ghost small" style={{ alignSelf: 'center' }} onClick={simulate}>
          Simulate payment (test mode)
        </button>
      )}
    </main>
  );
}

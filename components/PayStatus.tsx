'use client';
import { useEffect, useState } from 'react';

export default function PayStatus({ id, initial, returned = false }: { id: string; initial: string; returned?: boolean }) {
  const [status, setStatus] = useState(initial);

  useEffect(() => {
    if (status !== 'pending') return;
    let tick = returned ? -1 : 0;
    const check = async () => {
      tick++;
      // Just back from card/USSD checkout: ask Paystack straight away, then every ~15s.
      const verify = tick === 0 && returned ? true : tick % 3 === 0;
      try {
        const r = await fetch(`/api/pay/${id}${verify ? '?verify=1' : ''}`, { cache: 'no-store' });
        if (r.ok) setStatus((await r.json()).status);
      } catch {
        /* keep waiting */
      }
    };
    if (returned) check();
    const t = setInterval(check, 5000);
    return () => clearInterval(t);
  }, [id, status, returned]);

  if (status === 'paid') {
    return (
      <div className="stack">
        <div className="card center" style={{ background: 'var(--green)', color: 'var(--green-ink)', fontWeight: 800, fontSize: 20 }}>✓ Payment received. Thank you!</div>
        <a href={`/r/${id}`} className="btn ghost">View receipt</a>
      </div>
    );
  }
  if (status === 'expired' || status === 'failed') {
    return <div className="error center">This payment link has expired. Ask the seller for a new one.</div>;
  }
  return (
    <div className="center">
      <span className="pill wait"><span className="pulse" /> {returned ? 'Checking your payment…' : 'Waiting for your payment'}</span>
    </div>
  );
}

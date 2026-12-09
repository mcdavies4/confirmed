'use client';
import { useEffect, useState } from 'react';

export default function PayStatus({ id, initial }: { id: string; initial: string }) {
  const [status, setStatus] = useState(initial);

  useEffect(() => {
    if (status !== 'pending') return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/pay/${id}`, { cache: 'no-store' });
        if (r.ok) setStatus((await r.json()).status);
      } catch {
        /* keep waiting */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [id, status]);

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
      <span className="pill wait"><span className="pulse" /> Waiting for your transfer</span>
    </div>
  );
}

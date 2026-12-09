'use client';
import { useState } from 'react';
import { timeLagos } from '@/lib/format';

export type DeviceAlert = {
  id: string;
  device_id: string;
  staff_name: string | null;
  reason: 'other_business_sale' | 'new_business_blocked';
  created_at: string;
  resolved_at: string | null;
};

export default function SecurityAlerts({ initial }: { initial: DeviceAlert[] }) {
  const [alerts, setAlerts] = useState(initial);
  const open = alerts.filter((a) => !a.resolved_at);
  if (!open.length) return null;

  async function release(a: DeviceAlert) {
    const res = await fetch('/api/devices/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: a.device_id }),
    });
    if (res.ok) setAlerts((xs) => xs.map((x) => (x.id === a.id ? { ...x, resolved_at: new Date().toISOString() } : x)));
  }

  return (
    <div className="card stack" style={{ borderColor: 'var(--red)', gap: 10 }}>
      <div style={{ fontWeight: 800, color: '#fca5a5' }}>⚠️ Security alerts</div>
      {open.map((a) => (
        <div key={a.id} className="stack" style={{ gap: 6, paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
          <div className="small">
            {a.reason === 'new_business_blocked' ? (
              <>A phone used by <b>{a.staff_name ?? 'a cashier'}</b> at your shop tried to open its own Confirmed business. We blocked it.</>
            ) : (
              <>A phone used by <b>{a.staff_name ?? 'a cashier'}</b> at your shop took payments for <b>a different business</b>.</>
            )}
          </div>
          <div className="small muted">
            {new Date(a.created_at).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' })} {timeLagos(a.created_at)} ·
            Check today&rsquo;s report for missing sales, and turn off their access if needed.
          </div>
          <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => release(a)}>
            I know about this — release phone
          </button>
        </div>
      ))}
    </div>
  );
}

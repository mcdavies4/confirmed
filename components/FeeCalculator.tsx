'use client';
import { useState } from 'react';
import { breakdown, pct, type PricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';

export default function FeeCalculator({ cfg }: { cfg: PricingConfig }) {
  const [amount, setAmount] = useState('5000');
  const value = Math.min(5_000_000, Number(amount) || 0);
  const b = breakdown(value * 100, cfg);
  const w = (k: number) => (b.amountKobo ? `${(k / b.amountKobo) * 100}%` : '0%');

  return (
    <div className="card stack">
      <div style={{ fontWeight: 800, fontSize: 18 }}>Work out any sale</div>
      <input
        className="amount-input"
        style={{ fontSize: 30 }}
        inputMode="numeric"
        aria-label="Sale amount in naira"
        value={value ? `₦${value.toLocaleString('en-NG')}` : ''}
        placeholder="₦0"
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
      />

      {value >= 100 ? (
        <>
          <div className="fee-bar" aria-hidden>
            <span className="seg you" style={{ width: w(b.sellerKobo) }} />
            {cfg.feeBearer === 'subaccount' && <span className="seg ps" style={{ width: w(b.paystackKobo) }} />}
            <span className="seg cf" style={{ width: w(b.platformKobo) }} />
          </div>
          <div className="fee-lines">
            <div className="row"><span><i className="dot-you" /> You receive in your bank</span><b>{naira(b.sellerKobo)}</b></div>
            {cfg.feeBearer === 'subaccount' && (
              <div className="row"><span><i className="dot-ps" /> {cfg.processorName} fee ({pct(b.paystackKobo, b.amountKobo)})</span><b>{naira(b.paystackKobo)}</b></div>
            )}
            <div className="row"><span><i className="dot-cf" /> Confirmed fee ({pct(b.platformKobo, b.amountKobo)})</span><b>{naira(b.platformKobo)}</b></div>
            <div className="row muted small"><span>Customer pays</span><span>{naira(b.amountKobo)} — no extra charge</span></div>
          </div>
        </>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>Minimum sale is ₦100.</p>
      )}
    </div>
  );
}

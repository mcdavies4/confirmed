'use client';
import { breakdown, type PricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';

const EXAMPLES = [1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000, 250_000]; // whole-naira fees at 1.5% / 0.5%

/** Scrolling strip: every example sale, what the processor (Bachs/Paystack) takes, what Konfam takes, what the seller gets. */
export default function PricingTicker({ cfg }: { cfg: PricingConfig }) {
  const items = EXAMPLES.map((n) => breakdown(n * 100, cfg));
  const row = (key: string) => (
    <div className="ticker-row" aria-hidden={key === 'b'}>
      {items.map((b) => (
        <span className="ticker-item" key={`${key}-${b.amountKobo}`}>
          <b>{naira(b.amountKobo)} sale</b>
          <span className="t-ps">{cfg.processorName} {naira(b.paystackKobo)}</span>
          <span className="t-cf">Konfam {naira(b.platformKobo)}</span>
          <span className="t-you">You get {naira(b.sellerKobo)}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div className="ticker" role="region" aria-label="Example fees per sale">
      <div className="ticker-track">
        {row('a')}
        {row('b')}
      </div>
    </div>
  );
}

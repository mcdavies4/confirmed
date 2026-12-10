'use client';
import { breakdown, type PricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';

const EXAMPLES = [1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000];

/** Scrolling strip: every example sale, what the processor (Bachs/Paystack) takes, what Confirmed takes, what the seller gets. */
export default function PricingTicker({ cfg }: { cfg: PricingConfig }) {
  const items = EXAMPLES.map((n) => breakdown(n * 100, cfg));
  const row = (key: string) => (
    <div className="ticker-row" aria-hidden={key === 'b'}>
      {items.map((b) => (
        <span className="ticker-item" key={`${key}-${b.amountKobo}`}>
          <b>{naira(b.amountKobo)} sale</b>
          <span className="t-ps">{cfg.processorName} {naira(b.paystackKobo)}</span>
          <span className="t-cf">Confirmed {naira(b.platformKobo)}</span>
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

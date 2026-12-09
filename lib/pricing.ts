// Shared by server and client. Bachs processing fees vary by account and payment method,
// so Confirmed does not estimate them. The displayed seller figure is before the actual Bachs fee.
export type PricingConfig = {
  platformPercent: number;
  platformCapKobo: number;
};

export type Breakdown = {
  amountKobo: number;
  platformKobo: number;
  sellerBeforeBachsKobo: number;
};

function num(v: string | undefined, fallback: number) {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback;
}

export function pricingConfig(): PricingConfig {
  return {
    platformPercent: num(process.env.PLATFORM_FEE_PERCENT, 0.5),
    platformCapKobo: Math.round(num(process.env.PLATFORM_FEE_CAP_NAIRA, 500) * 100),
  };
}

export function platformFee(amountKobo: number, c: PricingConfig) {
  const pct = Math.round((amountKobo * c.platformPercent) / 100);
  return c.platformCapKobo > 0 ? Math.min(c.platformCapKobo, pct) : pct;
}

export function breakdown(amountKobo: number, c: PricingConfig): Breakdown {
  const platformKobo = platformFee(amountKobo, c);
  return { amountKobo, platformKobo, sellerBeforeBachsKobo: Math.max(0, amountKobo - platformKobo) };
}

export function pct(part: number, whole: number) {
  if (!whole) return '0%';
  return `${((part / whole) * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
}

// Shared by server and client. Server reads env via pricingConfig() and passes the result down.

export type PricingConfig = {
  platformPercent: number; // Confirmed's % of each sale
  platformCapKobo: number; // max Confirmed fee per sale
  paystackPercent: number;
  paystackFlatKobo: number;
  paystackFlatWaiverUnderKobo: number; // flat fee waived below this amount
  paystackCapKobo: number;
  feeBearer: 'subaccount' | 'account'; // who pays Paystack's fee
};

export type Breakdown = {
  amountKobo: number;
  paystackKobo: number;
  platformKobo: number;
  sellerKobo: number;
};

function num(v: string | undefined, fallback: number) {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback;
}

/** Server only (reads env). Defaults: Confirmed 0.5% capped at ₦500; Paystack 1.5% + ₦100, ₦100 waived under ₦2,500, capped at ₦2,000. */
export function pricingConfig(): PricingConfig {
  return {
    platformPercent: num(process.env.PLATFORM_FEE_PERCENT, 0.5),
    platformCapKobo: Math.round(num(process.env.PLATFORM_FEE_CAP_NAIRA, 500) * 100),
    paystackPercent: num(process.env.PAYSTACK_FEE_PERCENT, 1.5),
    paystackFlatKobo: Math.round(num(process.env.PAYSTACK_FEE_FLAT_NAIRA, 100) * 100),
    paystackFlatWaiverUnderKobo: Math.round(num(process.env.PAYSTACK_FLAT_WAIVED_UNDER_NAIRA, 2500) * 100),
    paystackCapKobo: Math.round(num(process.env.PAYSTACK_FEE_CAP_NAIRA, 2000) * 100),
    feeBearer: process.env.PAYSTACK_FEE_BEARER === 'account' ? 'account' : 'subaccount',
  };
}

export function paystackFee(amountKobo: number, c: PricingConfig) {
  const pct = Math.round((amountKobo * c.paystackPercent) / 100);
  const flat = amountKobo >= c.paystackFlatWaiverUnderKobo ? c.paystackFlatKobo : 0;
  return Math.min(c.paystackCapKobo, pct + flat);
}

export function platformFee(amountKobo: number, c: PricingConfig) {
  const pct = Math.round((amountKobo * c.platformPercent) / 100);
  return c.platformCapKobo > 0 ? Math.min(c.platformCapKobo, pct) : pct;
}

export function breakdown(amountKobo: number, c: PricingConfig): Breakdown {
  const paystackKobo = paystackFee(amountKobo, c);
  const platformKobo = platformFee(amountKobo, c);
  const sellerKobo = c.feeBearer === 'subaccount' ? amountKobo - paystackKobo - platformKobo : amountKobo - platformKobo;
  return { amountKobo, paystackKobo, platformKobo, sellerKobo: Math.max(0, sellerKobo) };
}

export function pct(part: number, whole: number) {
  if (!whole) return '0%';
  return `${((part / whole) * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
}

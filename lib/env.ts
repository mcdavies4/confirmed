export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable: ${name}`);
  return v;
}

/** True when real money is moving: Bachs set to live, or a live secret key. */
function liveMoney() {
  const e = (process.env.BACHS_ENVIRONMENT ?? '').toLowerCase();
  if (['live', 'production', 'prod'].includes(e)) return true;
  const key = process.env.BACHS_SECRET_KEY || process.env.BACHS_API_KEY || '';
  return key.startsWith('sk_live');
}

// "Simulate payment" marks a sale paid with no money. Never allowed with live money,
// whatever ALLOW_SIMULATE says — a cashier could use it to fake a payment.
export const allowSimulate = () => process.env.ALLOW_SIMULATE === 'true' && !liveMoney();

/** Provider for newly created shops. Shops keep the provider they were created with. */
export const newShopProvider = (): 'bachs' | 'paystack' => (process.env.PAYMENT_PROVIDER === 'paystack' ? 'paystack' : 'bachs');

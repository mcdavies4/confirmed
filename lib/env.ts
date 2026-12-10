export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable: ${name}`);
  return v;
}

export const allowSimulate = () => process.env.ALLOW_SIMULATE === 'true';

/** Provider for newly created shops. Shops keep the provider they were created with. */
export const newShopProvider = (): 'bachs' | 'paystack' => (process.env.PAYMENT_PROVIDER === 'paystack' ? 'paystack' : 'bachs');

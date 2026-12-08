export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable: ${name}`);
  return v;
}

export const allowSimulate = () => process.env.ALLOW_SIMULATE === 'true';

import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { startPlanCheckout } from '@/lib/plan';

// Owner starts (or renews) the monthly plan. Returns the Bachs checkout to pay on.
export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  try {
    const url = await startPlanCheckout({
      sellerId: auth.m.sellerId,
      email: auth.user.email ?? '',
      appUrl: process.env.APP_URL || new URL(request.url).origin,
    });
    return NextResponse.json({ url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

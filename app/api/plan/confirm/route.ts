import { NextResponse } from 'next/server';
import { confirmPlanPayment } from '@/lib/plan';

// Bachs sends the owner back here after paying. Never trusts the redirect: confirmPlanPayment checks with Bachs.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = process.env.APP_URL || url.origin;
  const ref = url.searchParams.get('ref');
  const r = ref ? await confirmPlanPayment({ reference: ref }).catch(() => 'pending') : 'unknown';
  return NextResponse.redirect(`${origin}/settings?plan=${r}`);
}

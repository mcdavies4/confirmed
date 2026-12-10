import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { refreshBachsSeller } from '@/lib/bachsSeller';

// Bachs sends the owner back here after its onboarding page. Re-read the account, then go to the dashboard.
export async function GET(request: Request) {
  const origin = process.env.APP_URL || new URL(request.url).origin;
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);
  await refreshBachsSeller({ sellerId: user.id }).catch(() => null);
  return NextResponse.redirect(`${origin}/dashboard`);
}

import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { createAccountOnboardingLink, getConnectedAccount } from '@/lib/bachs';

export async function GET(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url));
  const { data: seller } = await createAdmin().from('sellers').select('bachs_account_id, bachs_onboarding_completed_at').eq('id', user.id).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.redirect(new URL('/onboarding', request.url));
  try {
    const account = await getConnectedAccount(seller.bachs_account_id);
    const outstanding = account.requirements?.currently_due ?? [];
    if (!account.liveness_owed && outstanding.length === 0) return NextResponse.redirect(new URL('/onboarding/bachs/complete', request.url));
    const type = account.liveness_owed ? 'liveness' : seller.bachs_onboarding_completed_at ? 'update' : 'onboarding';
    const link = await createAccountOnboardingLink(seller.bachs_account_id, process.env.APP_URL || new URL(request.url).origin, type);
    return NextResponse.redirect(link.url);
  } catch {
    return NextResponse.redirect(new URL('/onboarding/bachs/complete?error=refresh', request.url));
  }
}

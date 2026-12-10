import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { onboardingLink } from '@/lib/bachs';

// Owner taps "Finish verification" (or Bachs's link expired): send them to a fresh Bachs onboarding page.
export async function GET(request: Request) {
  const origin = process.env.APP_URL || new URL(request.url).origin;
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const { data: seller } = await createAdmin().from('sellers').select('bachs_account_id').eq('id', user.id).maybeSingle();
  if (!seller?.bachs_account_id) return NextResponse.redirect(`${origin}/dashboard`);

  try {
    return NextResponse.redirect(await onboardingLink(seller.bachs_account_id, origin));
  } catch (e) {
    return NextResponse.redirect(`${origin}/dashboard?bachs_error=${encodeURIComponent((e as Error).message.slice(0, 200))}`);
  }
}

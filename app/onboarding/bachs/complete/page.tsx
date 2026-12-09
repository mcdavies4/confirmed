import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { getConnectedAccount, getConnectedAccountCapabilities } from '@/lib/bachs';

export const dynamic = 'force-dynamic';

export default async function BachsOnboardingComplete() {
  const { user } = await getUser();
  if (!user) redirect('/login');
  const admin = createAdmin();
  const { data: seller } = await admin.from('sellers').select('bachs_account_id, business_name').eq('id', user.id).maybeSingle();
  if (!seller?.bachs_account_id) redirect('/onboarding');

  let bankStatus = 'pending';
  let payoutStatus = 'pending';
  let cardStatus = 'pending';
  let outstanding: string[] = [];
  let livenessOwed = false;
  let issue = '';
  try {
    const [account, capabilityList] = await Promise.all([getConnectedAccount(seller.bachs_account_id), getConnectedAccountCapabilities(seller.bachs_account_id)]);
    const caps = Object.fromEntries((capabilityList.items ?? []).map((c) => [c.name, c]));
    bankStatus = (caps.bank_transfer as { status?: string } | undefined)?.status ?? 'pending';
    payoutStatus = (caps.payouts as { status?: string } | undefined)?.status ?? 'pending';
    cardStatus = (caps.ngn_card_collection as { status?: string } | undefined)?.status ?? 'pending';
    outstanding = account.requirements?.currently_due ?? [];
    livenessOwed = account.liveness_owed === true;
    await admin.from('sellers').update({
      bachs_bank_transfer_status: bankStatus,
      bachs_payouts_status: payoutStatus,
      bachs_card_status: cardStatus,
      bachs_onboarding_status: outstanding.length ? 'action_required' : 'submitted',
      ...(outstanding.length ? {} : { bachs_onboarding_completed_at: new Date().toISOString() }),
    }).eq('id', user.id);
  } catch (e) {
    issue = (e as Error).message;
  }

  const ready = bankStatus === 'active' && payoutStatus === 'active';
  const waitingReview = !ready && !issue && outstanding.length === 0 && !livenessOwed;
  return (
    <main className="wrap stack">
      <div className="brand"><span className="dot" /> Confirmed</div>
      <div className="card stack">
        <h1 style={{ margin: 0 }}>Bachs setup {ready ? 'connected' : 'received'}</h1>
        <p className="muted">{seller.business_name}</p>
        <div className="row"><span>Bank-transfer payments</span><b>{bankStatus}</b></div>
        <div className="row"><span>Card payments</span><b>{cardStatus}</b></div>
        <div className="row"><span>Merchant payouts</span><b>{payoutStatus}</b></div>
        {outstanding.length > 0 && <div className="error">Bachs still needs: {outstanding.join(', ')}</div>}
        {livenessOwed && <div className="error">Bachs still requires the account holder's selfie video verification.</div>}
        {issue && <div className="error">Could not refresh Bachs status: {issue}</div>}
        <p className="small muted">Confirmed only turns a sale green after Bachs sends a signed payment confirmation. A return from onboarding by itself does not activate payment processing.</p>
        {ready ? <Link className="btn" href="/dashboard">Continue to Confirmed</Link> : waitingReview ? <p className="small muted">Your information has been submitted. Bachs review is pending; you can return to this page later to refresh the status.</p> : <Link className="btn" href="/onboarding/bachs/refresh">Continue Bachs verification</Link>}
        <Link className="btn ghost" href="/settings">Settings</Link>
      </div>
    </main>
  );
}

import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { getMembership } from '@/lib/membership';
import OnboardingForm from '@/components/OnboardingForm';
import SignOutButton from '@/components/SignOutButton';

export default async function Onboarding() {
  const { user } = await getUser();
  if (!user) redirect('/login');
  const membership = await getMembership(user);
  if (membership) redirect('/dashboard');

  return (
    <main className="wrap stack">
      <div className="row"><div className="brand"><span className="dot" /> Confirmed</div><SignOutButton /></div>
      <div className="card small" style={{ borderStyle: 'dashed' }}>
        <b>Are you a cashier?</b>{' '}
        <span className="muted">Don&rsquo;t fill this in. Ask the owner to add <b>{user.email}</b> under Staff, then sign in again.</span>
      </div>
      <div>
        <h2 style={{ margin: '8px 0 4px' }}>Set up your business</h2>
        <p className="muted" style={{ margin: 0 }}>Set up your business in Confirmed. We only request the payout permissions needed to receive your sales; you do not need a separate Bachs account.</p>
      </div>
      <OnboardingForm existingEmail={user.email ?? ''} />
    </main>
  );
}

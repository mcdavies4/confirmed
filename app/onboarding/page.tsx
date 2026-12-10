import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { getMembership } from '@/lib/membership';
import OnboardingForm from '@/components/OnboardingForm';
import BachsOnboardingForm from '@/components/BachsOnboardingForm';
import { newShopProvider } from '@/lib/env';
import SignOutButton from '@/components/SignOutButton';

export default async function Onboarding() {
  const { user } = await getUser();
  if (!user) redirect('/login');
  if (await getMembership(user)) redirect('/dashboard');

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> Confirmed</div>
        <SignOutButton />
      </div>

      <div className="card small" style={{ borderStyle: 'dashed' }}>
        <b>Are you a cashier?</b>{' '}
        <span className="muted">
          Don&rsquo;t fill this in. Ask the owner to add <b>{user.email}</b> under Staff, then sign in again.
        </span>
      </div>

      <div>
        <h2 style={{ margin: '8px 0 4px' }}>Set up your business</h2>
        <p className="muted" style={{ margin: 0 }}>
          Payments go straight to your own account. Confirmed never holds your money.
        </p>
      </div>
      {newShopProvider() === 'bachs' ? <BachsOnboardingForm /> : <OnboardingForm />}
    </main>
  );
}

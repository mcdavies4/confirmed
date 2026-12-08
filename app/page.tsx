import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';

export default async function Home() {
  const { user } = await getUser();
  if (user) redirect('/dashboard');

  return (
    <main className="wrap hero">
      <div className="brand"><span className="dot" /> Confirmed</div>
      <h1>No more fake alerts.</h1>
      <p>
        Every sale gets its own account number. Your phone says <b>&ldquo;₦5,000 received&rdquo;</b> out loud
        only when the money has truly landed. Screenshots and SMS can&rsquo;t fool it.
      </p>

      <div className="card" style={{ margin: '22px 0' }}>
        <ol className="steps">
          <li>Type the amount and tap <b>Create sale</b>.</li>
          <li>Customer transfers to the account number on your screen.</li>
          <li>Your phone chimes and announces the payment. Money settles to your own bank.</li>
        </ol>
      </div>

      <Link href="/login" className="btn">Get started — it&rsquo;s free to try</Link>
      <p className="small muted center" style={{ marginTop: 14 }}>No box to buy. Works on any Android phone.</p>
    </main>
  );
}

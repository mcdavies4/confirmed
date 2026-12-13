import type { Metadata } from 'next';
import Link from 'next/link';
import { getUser } from '@/lib/supabase/server';
import DeleteAccountRequest from '@/components/DeleteAccountRequest';

export const metadata: Metadata = { title: 'Delete your account · Konfam' };
const CONTACT = 'the36thltd@outlook.com';

export default async function DeleteAccount() {
  const { user } = await getUser();
  return (
    <main className="wrap stack" style={{ maxWidth: 640, lineHeight: 1.6 }}>
      <Link href="/" className="brand"><span className="dot" /> Konfam</Link>
      <h1 style={{ marginBottom: 0 }}>Delete your Konfam account</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Konfam · The 36th Solutions Ltd</p>

      <div className="card stack">
        <b>How to ask for deletion</b>
        {user ? (
          <DeleteAccountRequest email={user.email ?? ''} />
        ) : (
          <>
            <p style={{ margin: 0 }}>
              <Link href="/login">Sign in</Link>, then come back to konfam.xyz/delete-account and tap the button, or email{' '}
              <a href={`mailto:${CONTACT}?subject=Delete%20my%20Konfam%20account`}>{CONTACT}</a> from the email address you
              use for Konfam with the subject &ldquo;Delete my Konfam account&rdquo;.
            </p>
          </>
        )}
        <p className="small muted" style={{ margin: 0 }}>
          In the app: Settings → Delete my account. We confirm by email and finish within 30 days.
        </p>
      </div>

      <h2>What gets deleted</h2>
      <ul>
        <li>Your sign-in (email) and your access to the shop.</li>
        <li>For shop owners: business profile, staff list, items, counter screens, notification tokens and settings.</li>
        <li>Staff accounts linked to the shop are switched off.</li>
      </ul>

      <h2>What we keep, and for how long</h2>
      <ul>
        <li>
          Payment and sales records, because financial, tax and anti-fraud laws require it. They are kept only for as long as
          those laws require, then deleted.
        </li>
        <li>Records held by our payment partner (Bachs or Paystack) follow their own legal retention rules.</li>
      </ul>
      <p>
        Before you delete, withdraw any balance on the Money page. See our <Link href="/privacy">privacy policy</Link> for
        more.
      </p>
    </main>
  );
}

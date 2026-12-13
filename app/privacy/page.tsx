import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy policy · Konfam' };

const UPDATED = '13 December 2026';
const CONTACT = 'the36thltd@outlook.com';

export default function Privacy() {
  return (
    <main className="wrap stack" style={{ maxWidth: 760, lineHeight: 1.6 }}>
      <Link href="/" className="brand"><span className="dot" /> Konfam</Link>
      <h1 style={{ marginBottom: 0 }}>Privacy policy</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Last updated {UPDATED}</p>

      <p>
        Konfam (konfam.xyz and the Konfam Android app) helps shops confirm that a customer&rsquo;s payment has really arrived
        before goods leave the counter. Konfam is run by <b>The 36th Solutions Ltd</b> (RC 9440452), Plot 1198, CRD Lugbe,
        Abuja, Nigeria. We decide how your data is used, and we follow the Nigeria Data Protection Act 2023.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> the email address you sign in with, your business name, and the names and emails of staff you invite.</li>
        <li><b>Payout details:</b> the bank, account number and account name your money is paid into. These are passed to our payment partner to pay you.</li>
        <li><b>Sales records:</b> amount, items, time, which cashier made the sale, how it was paid, and the payer name and bank that the payment provider reports for transfers.</li>
        <li><b>Identity checks:</b> BVN and ID checks are done by our payment partner, Bachs, on their own secure page. Konfam does not see or store your BVN or ID documents.</li>
        <li><b>Device information:</b> a random device ID stored in a cookie (to spot unknown phones on a shop account), and a notification token so we can send payment alerts to your phone.</li>
        <li><b>Technical logs:</b> IP address, browser type and error logs kept by our hosting provider for security and fixing problems.</li>
      </ul>
      <p>Customers who pay a shop through Konfam do not need an account. We only receive what the payment provider reports about their payment.</p>

      <h2>How we use it</h2>
      <ul>
        <li>To create payment requests, confirm payments with the payment provider and alert the shop.</li>
        <li>To pay shops out to their own bank and show balances, payouts and reports.</li>
        <li>To protect shops from fraud, such as fake transfer alerts or a staff member using an unknown phone.</li>
        <li>To send sign-in codes, payment alerts and the optional evening summary email.</li>
        <li>To meet legal, tax and anti-fraud obligations.</li>
      </ul>
      <p>We do not sell your data and we do not use it for advertising.</p>

      <h2>Who we share it with</h2>
      <p>Only the services we need to run Konfam:</p>
      <ul>
        <li><b>Bachs</b> (and Paystack for older shops): licensed payment processors that collect payments, verify identity and pay out to your bank.</li>
        <li><b>Supabase</b>: our database and sign-in provider.</li>
        <li><b>Vercel</b>: hosts the website.</li>
        <li><b>Resend</b>: sends sign-in codes and summary emails.</li>
        <li><b>Google Firebase</b>: delivers payment alerts to the Android app.</li>
      </ul>
      <p>
        Some of these providers store data outside Nigeria, for example in the EU, UK or USA. We only use providers that protect
        data to a standard the law accepts. We may also share data when the law requires it, such as with a court or regulator.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account for as long as you use Konfam. Payment and sales records are kept for as long as financial,
        tax and anti-fraud laws require after your account is closed, then deleted. Everything else is deleted when you
        delete your account.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct, export or delete your data, or object to how we use it. To delete your account, follow
        the steps on our <Link href="/delete-account">account deletion page</Link>. For anything else, email{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. We reply within 30 days. You can also complain to the Nigeria Data
        Protection Commission.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit, payment webhooks are signature-checked, and every payment is re-checked with the payment
        provider before a sale is marked paid. Staff can only see their own sales.
      </p>

      <h2>Children</h2>
      <p>Konfam is for businesses and is not meant for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy we will update the date above and, for important changes, tell shop owners by email.</p>

      <p className="small muted">Questions: <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </main>
  );
}

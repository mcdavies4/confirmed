import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { pricingConfig } from '@/lib/pricing';
import { naira } from '@/lib/format';
import PricingTicker from '@/components/PricingTicker';
import FeeCalculator from '@/components/FeeCalculator';

export default async function Home() {
  const { user } = await getUser();
  if (user) redirect('/dashboard');

  const cfg = pricingConfig();

  return (
    <>
      <PricingTicker cfg={cfg} />
      <main className="wrap hero">
        <div className="brand"><span className="dot" /> Confirmed</div>
        <h1>No more fake alerts.</h1>
        <p>
          Every sale gets its own secure bank-transfer checkout. Your phone says <b>&ldquo;₦5,000 received&rdquo;</b> out loud
          only after Bachs confirms the payment. Screenshots and SMS can&rsquo;t fool it.
        </p>

        <div className="card" style={{ margin: '22px 0' }}>
          <ol className="steps">
            <li>Your cashier types the amount and taps <b>Create sale</b>.</li>
            <li>Customer scans the QR or opens the payment link, then pays by bank transfer or card where Bachs has enabled it for that merchant.</li>
            <li>The phone chimes and speaks. You get an alert wherever you are. Eligible funds are paid out to your approved bank destination through Bachs.</li>
          </ol>
        </div>

        <Link href="/login" className="btn">Get started — no setup fee</Link>

        <section id="pricing" className="stack" style={{ marginTop: 36 }}>
          <h2 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>Simple, open pricing</h2>
          <p style={{ margin: 0 }}>
            No monthly fee. No device to buy. You only pay when a payment is confirmed, and it&rsquo;s taken
            automatically, so there&rsquo;s nothing to invoice and nothing hidden.
          </p>

          <div className="price-grid">
            <div className="card price-card">
              <div className="small muted">Confirmed</div>
              <div className="price">{cfg.platformPercent}%</div>
              <div className="small muted">
                {cfg.platformCapKobo > 0 ? <>never more than <b>{naira(cfg.platformCapKobo)}</b> a sale</> : 'per sale'}
              </div>
            </div>
            <div className="card price-card">
              <div className="small muted">Bachs processing fee</div>
              <div className="price">Account-specific</div>
              <div className="small muted">Varies by payment method and merchant agreement</div>
            </div>
          </div>

          <FeeCalculator cfg={cfg} />

          <div className="card small stack" style={{ gap: 8 }}>
            <b>What every payment gets you</b>
            <span>✓ A unique checkout for every sale, with a fixed amount and expiry</span>
            <span>✓ Green screen + spoken alert only after the bank confirms the money</span>
            <span>✓ Payer details on receipts when supplied by the sending bank</span>
            <span>✓ Instant alert on the owner&rsquo;s phone, with which cashier took it</span>
            <span>✓ Daily report per cashier + CSV download</span>
            <span>✓ Your proceeds stay in your Bachs connected account and can be paid out to your approved bank destination</span>
          </div>

          <p className="small muted" style={{ margin: 0 }}>
            Bachs processing charges are separate from Confirmed&rsquo;s platform fee and vary by payment method and connected account. They are deducted from the merchant’s proceeds, not added to the customer’s bill. Confirm your actual rates with Bachs.
          </p>
        </section>

        <Link href="/login" className="btn" style={{ marginTop: 24 }}>Start taking confirmed payments</Link>
      </main>
    </>
  );
}

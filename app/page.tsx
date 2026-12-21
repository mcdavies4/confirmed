import Link from 'next/link';
import PlayBadge from '@/components/PlayBadge';
import HowToVideo from '@/components/HowToVideo';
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
  const sellerPaysPaystack = cfg.feeBearer === 'subaccount';

  return (
    <>
      <PricingTicker cfg={cfg} />
      <main className="wrap hero">
        <div className="brand"><span className="dot" /> Konfam</div>
        <h1>No more fake alerts.</h1>
        <p>
          Every sale gets its own account number. Your phone says <b>&ldquo;₦5,000 received&rdquo;</b> out loud
          only when the money has truly landed. Screenshots and SMS can&rsquo;t fool it.
        </p>
        <p className="small muted" style={{ marginTop: 8 }}>
          For shops <b>and individuals</b>. No CAC needed: just verify with your BVN and NIN.
        </p>

        <div className="card" style={{ margin: '22px 0' }}>
          <ol className="steps">
            <li>Your cashier types the amount and taps <b>Create sale</b>.</li>
            <li>Customer transfers to the account number on the screen — or scans to pay by card or USSD.</li>
            <li>The phone chimes and speaks. You get an alert wherever you are. Your money goes to your own bank every night.</li>
          </ol>
        </div>

        <Link href="/login" className="btn">Get started — no setup fee</Link>
        <PlayBadge note="Android app · loud alerts even when the phone is locked" />

        <section id="how-it-works" className="stack" style={{ marginTop: 36 }}>
          <h2 style={{ margin: 0 }}>Watch how it works</h2>
          <p className="muted" style={{ margin: 0 }}>Choose how you sell, add a cashier, pair a counter screen and take a payment, in under 3 minutes.</p>
          <HowToVideo />
        </section>

        <section id="pricing" className="stack" style={{ marginTop: 36 }}>
          <h2 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>Simple, open pricing</h2>
          <p style={{ margin: 0 }}>
            No monthly fee. No device to buy. You only pay when a payment is confirmed, and it&rsquo;s taken
            automatically, so there&rsquo;s nothing to invoice and nothing hidden.
          </p>

          <div className="price-grid">
            <div className="card price-card">
              <div className="small muted">Konfam · pay as you go</div>
              <div className="price">{cfg.platformPercent}%</div>
              <div className="small muted">
                {cfg.platformCapKobo > 0 ? <>never more than <b>{naira(cfg.platformCapKobo)}</b> a sale</> : 'per sale'}
                {cfg.freeUnderKobo > 0 && <><br /><b>Free</b> on sales under {naira(cfg.freeUnderKobo)}</>}
              </div>
            </div>
            {cfg.planMonthlyKobo > 0 && (
              <div className="card price-card">
                <div className="small muted">Konfam · monthly plan</div>
                <div className="price">{naira(cfg.planMonthlyKobo)}</div>
                <div className="small muted">a month · <b>no Konfam fee</b> on any sale ({cfg.processorName}&rsquo;s processing fee still applies)</div>
              </div>
            )}
            <div className="card price-card">
              <div className="small muted">{cfg.processorName} (payment processing)</div>
              <div className="price">{cfg.paystackPercent}%{cfg.paystackFlatKobo > 0 && <> + {naira(cfg.paystackFlatKobo)}</>}</div>
              <div className="small muted">
                {cfg.paystackFlatKobo > 0 && cfg.paystackFlatWaiverUnderKobo > 0 && <>{naira(cfg.paystackFlatKobo)} waived under {naira(cfg.paystackFlatWaiverUnderKobo)} · </>}
                capped at {naira(cfg.paystackCapKobo)}
                {!sellerPaysPaystack && <><br /><b>Paid by Konfam</b></>}
              </div>
            </div>
          </div>

          <FeeCalculator cfg={cfg} />

          <div className="card small stack" style={{ gap: 8 }}>
            <b>What every payment gets you</b>
            <span>✓ A fresh account number just for that sale — no mix-ups, no guessing who paid</span>
            <span>✓ Green screen + spoken alert only after the bank confirms the money</span>
            <span>✓ Payer&rsquo;s name and bank on every receipt</span>
            <span>✓ Instant alert on the owner&rsquo;s phone, with which cashier took it</span>
            <span>✓ Daily report per cashier + CSV download</span>
            <span>✓ Money goes to your own account and pays out to your bank every night — we never hold it</span>
            <span>✓ No POS machine to buy or rent, no paper rolls — any phone works as the counter screen</span>
          </div>

          <p className="small muted" style={{ margin: 0 }}>
            {cfg.processorName}&rsquo;s fee is {cfg.processorName}&rsquo;s published rate for Nigerian bank transfers and goes to{' '}
            {cfg.processorName}, not to us. Card payments may cost a little more. Your customer pays exactly the sale amount — no extra charge to them.
          </p>
        </section>

        <Link href="/login" className="btn" style={{ marginTop: 24 }}>Start taking confirmed payments</Link>
        <div style={{ marginTop: 16 }}><PlayBadge /></div>
        <footer className="small muted center" style={{ padding: '24px 0' }}>
        Konfam by The 36th Solutions Ltd · <a href="mailto:support@konfam.xyz">support@konfam.xyz</a> · <a href="/privacy">Privacy</a> · <a href="/delete-account">Delete account</a>
      </footer>
    </main>
    </>
  );
}

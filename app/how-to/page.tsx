import type { Metadata } from 'next';
import Link from 'next/link';
import HowToVideo from '@/components/HowToVideo';

export const metadata: Metadata = {
  title: 'How to set up Konfam',
  description: 'Choose how you sell, add a cashier, pair a counter screen and take your first payment, in under 3 minutes.',
  openGraph: { images: ['/konfam-how-to-poster.jpg'] },
};

export default function HowTo() {
  return (
    <main className="wrap stack" style={{ maxWidth: 900 }}>
      <Link href="/" className="brand"><span className="dot" /> Konfam</Link>
      <h1 style={{ marginBottom: 0 }}>How to set up Konfam</h1>
      <p className="muted" style={{ marginTop: 0 }}>Two minutes, one step at a time.</p>
      <HowToVideo />
      <ol className="stack" style={{ gap: 6, paddingLeft: 20 }}>
        <li><b>Add a cashier:</b> Staff → name and email → Add cashier → Send invite. The cashier signs in at konfam.xyz with that email.</li>
        <li><b>Pair a counter screen:</b> ⚙︎ Settings → Add counter screen. On a spare phone open <b>konfam.xyz/counter</b> and type the code.</li>
        <li><b>Take a payment:</b> enter the amount, pick the counter screen, tap Create sale. Release goods only after Konfam confirms.</li>
      </ol>
      <Link className="btn" href="/login">Get started</Link>
    </main>
  );
}

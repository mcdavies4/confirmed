import type { Metadata } from 'next';
import Link from 'next/link';
import HowToVideo from '@/components/HowToVideo';
import PlayBadge from '@/components/PlayBadge';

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
      <p className="muted" style={{ marginTop: 0 }}>Under three minutes, one step at a time.</p>
      <HowToVideo />
      <ol className="stack" style={{ gap: 6, paddingLeft: 20 }}>
        <li><b>Choose how you sell:</b> just your phone, your phone plus a counter screen, or cashiers.</li>
        <li><b>Add a cashier:</b> Staff → name and email → Add cashier. They scan the QR with their phone camera, tap Continue and type the emailed code.</li>
        <li><b>Pair a counter screen:</b> ⚙︎ Settings → Add counter screen. Scan the QR with the spare phone&rsquo;s camera (or open <b>konfam.xyz/counter</b> and type the code).</li>
        <li><b>Take a payment:</b> enter the amount, pick where to show it, tap Create sale. Release goods only after Konfam confirms.</li>
      </ol>
      <Link className="btn" href="/login">Get started</Link>
      <PlayBadge note="Get the Android app for loud payment alerts" />
    </main>
  );
}

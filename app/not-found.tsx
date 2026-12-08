import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="wrap stack center">
      <h2>Not found</h2>
      <Link href="/" className="btn ghost">Go home</Link>
    </main>
  );
}

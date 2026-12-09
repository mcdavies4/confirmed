import type { Metadata, Viewport } from 'next';
import CounterScreen from '@/components/CounterScreen';

export const metadata: Metadata = {
  title: 'Confirmed counter',
  robots: { index: false },
  manifest: '/counter.webmanifest',
  appleWebApp: { capable: true, title: 'Counter', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: '#0b1f17', width: 'device-width', initialScale: 1, maximumScale: 1 };

// Customer-facing screen. Paired by the owner; no staff login on this device.
export default function CounterPage() {
  return <CounterScreen />;
}

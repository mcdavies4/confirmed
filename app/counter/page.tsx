import type { Metadata, Viewport } from 'next';
import CounterScreen from '@/components/CounterScreen';

export const metadata: Metadata = {
  title: 'Konfam counter',
  robots: { index: false },
  manifest: '/counter.webmanifest',
  appleWebApp: { capable: true, title: 'Counter', statusBarStyle: 'default' },
};
export const viewport: Viewport = { themeColor: '#f3f6f4', width: 'device-width', initialScale: 1, maximumScale: 1 };

// Customer-facing screen. Paired by the owner; no staff login on this device.
export default function CounterPage() {
  return <CounterScreen />;
}

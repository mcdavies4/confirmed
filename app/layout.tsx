import type { Metadata, Viewport } from 'next';
import './globals.css';
import HelpButton from '@/components/HelpButton';

export const metadata: Metadata = {
  title: 'Konfam — no more fake alerts',
  description: 'A fresh account number for every sale, and a voice alert only when the money truly lands.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-180.png' },
  appleWebApp: { capable: true, title: 'Konfam', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: '#0b1f17',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <HelpButton />
      </body>
    </html>
  );
}

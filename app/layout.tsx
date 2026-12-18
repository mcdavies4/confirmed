import type { Metadata, Viewport } from 'next';
import './globals.css';
import HelpButton from '@/components/HelpButton';

export const metadata: Metadata = {
  title: 'Konfam — no more fake alerts',
  description: 'A fresh account number for every sale, and a voice alert only when the money truly lands.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-180.png' },
  appleWebApp: { capable: true, title: 'Konfam', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#f3f6f4',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Runs before the page is drawn: marks the Android app so web-only bits (like the Play Store button) never flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(window.Capacitor||/KonfamApp/.test(navigator.userAgent))document.documentElement.classList.add('in-app')}catch(e){}",
          }}
        />
      </head>
      <body>
        {children}
        <HelpButton />
      </body>
    </html>
  );
}

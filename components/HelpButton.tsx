'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Pages customers see (paying, receipts, counter screen) never show the help button.
const HIDE = ['/pay', '/b/', '/r/', '/counter', '/privacy', '/delete-account', '/admin'];
const PAGE: Record<string, string> = {
  '/dashboard': 'Today', '/money': 'Money', '/staff': 'Staff', '/settings': 'Settings', '/onboarding': 'Shop setup',
  '/login': 'Sign in', '/items': 'Items', '/reports': 'Reports', '/close': 'Close till', '/how-to': 'How-to video', '/': 'Homepage',
};

function link(topic?: string, page?: string) {
  const num = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '').replace(/\D/g, '');
  const text = `Hi Konfam, I need help${topic ? ` with "${topic}"` : ''}${page ? ` (on the ${page} page)` : ''}.`;
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : `mailto:the36thltd@outlook.com?subject=${encodeURIComponent('Konfam help')}&body=${encodeURIComponent(text)}`;
}

/** Floating "Need help?" that opens WhatsApp (or email) with the page and step already typed. */
export default function HelpButton() {
  const path = usePathname() || '/';
  const page = PAGE[path] ?? PAGE['/' + path.split('/')[1]] ?? path;

  useEffect(() => {
    (window as unknown as { konfamHelp?: (t: string) => void }).konfamHelp = (t: string) => {
      window.location.href = link(t, page);
    };
  }, [page]);

  if (HIDE.some((h) => path.startsWith(h))) return null;
  return (
    <a className="help-fab" href={link(undefined, page)} target="_blank" rel="noopener noreferrer" aria-label="Need help? Chat with Konfam">
      <span aria-hidden>💬</span> Need help?
    </a>
  );
}

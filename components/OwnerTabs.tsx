import Link from 'next/link';

const TABS = [
  { href: '/dashboard', label: 'Today' },
  { href: '/reports', label: 'Reports' },
  { href: '/money', label: 'Money' },
  { href: '/items', label: 'Items' },
  { href: '/staff', label: 'Staff' },
  { href: '/settings', label: '⚙︎' },
];

export default function OwnerTabs({ active }: { active: string }) {
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={`tab${t.href === active ? ' active' : ''}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

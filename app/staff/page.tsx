import Link from 'next/link';
import { requireOwner } from '@/lib/membership';
import StaffManager, { type StaffMember } from '@/components/StaffManager';
import SignOutButton from '@/components/SignOutButton';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  const { supabase, m } = await requireOwner();
  const { data } = await supabase
    .from('staff')
    .select('id, name, email, active, user_id, invited_at, joined_at')
    .eq('seller_id', m.sellerId)
    .order('invited_at', { ascending: true });

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <nav className="tabs">
        <Link href="/dashboard" className="tab">Today</Link>
        <Link href="/reports" className="tab">Reports</Link>
        <Link href="/staff" className="tab active">Staff</Link>
      </nav>
      <StaffManager initial={(data ?? []) as StaffMember[]} />
      <div className="card small muted stack" style={{ gap: 6 }}>
        <b style={{ color: 'var(--text)' }}>What cashiers can and can&rsquo;t do</b>
        <span>✓ Create sales and see the green confirmation + voice alert</span>
        <span>✓ See only their own sales and their own daily total</span>
        <span>✗ Can&rsquo;t see your bank details, other staff, reports or the business total</span>
      </div>
    </main>
  );
}

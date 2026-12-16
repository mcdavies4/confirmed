import Link from 'next/link';
import { requireOwner } from '@/lib/membership';
import StaffManager, { type StaffMember } from '@/components/StaffManager';
import SignOutButton from '@/components/SignOutButton';
import OwnerTabs from '@/components/OwnerTabs';
import SecurityAlerts, { type DeviceAlert } from '@/components/SecurityAlerts';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  const { supabase, m } = await requireOwner();
  const { data } = await supabase
    .from('staff')
    .select('id, name, email, active, user_id, invited_at, joined_at')
    .eq('seller_id', m.sellerId)
    .order('invited_at', { ascending: true });

  const { data: alerts } = await supabase
    .from('device_alerts')
    .select('id, device_id, staff_name, reason, created_at, resolved_at')
    .eq('seller_id', m.sellerId)
    .order('created_at', { ascending: false })
    .limit(20);

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/staff" />
      <SecurityAlerts initial={(alerts ?? []) as DeviceAlert[]} />
      <StaffManager initial={(data ?? []) as StaffMember[]} shopName={m.businessName} />
      <div className="card small muted stack" style={{ gap: 6 }}>
        <b style={{ color: 'var(--text)' }}>What cashiers can and can&rsquo;t do</b>
        <span>✓ Create sales and see the green confirmation + voice alert</span>
        <span>✓ See only their own sales and their own daily total</span>
        <span>✓ See your shop code and the name money settles to (so customers can check)</span>
        <span>✗ Can&rsquo;t see your full account number, other staff, reports or the business total</span>
      </div>
      <div className="card small muted stack" style={{ gap: 6 }}>
        <b style={{ color: 'var(--text)' }}>How we protect you from a cashier using their own account</b>
        <span>• <b>No ping on your phone = not your money.</b> Every real sale alerts you. A sale on someone else&rsquo;s account never will.</span>
        <span>• Your <b>shop code</b> and <b>settlement name</b> are on every sale screen. Put the counter sign up so customers check them.</span>
        <span>• If a phone your cashier used takes payments for another business, you get an alert straight away, and that phone can&rsquo;t open a new business for 30 days.</span>
      </div>
    </main>
  );
}

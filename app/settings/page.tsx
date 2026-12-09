import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { asVoice } from '@/lib/voice';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import SettingsForm from '@/components/SettingsForm';
import EnableNotifications from '@/components/EnableNotifications';
import CountersManager, { type CounterItem } from '@/components/CountersManager';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { user, m } = await requireOwner();
  const { data: s } = await createAdmin()
    .from('sellers')
    .select('voice_lang, email_summary, shop_code')
    .eq('id', m.sellerId)
    .maybeSingle();

  const { data: counters } = await createAdmin()
    .from('counters')
    .select('id, name, pair_code, pair_expires_at, paired_at, last_seen, active')
    .eq('seller_id', m.sellerId)
    .order('created_at');

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/settings" />
      <CountersManager initial={(counters ?? []) as CounterItem[]} />
      <SettingsForm voice={asVoice(s?.voice_lang)} emailSummary={s?.email_summary ?? true} email={user.email ?? ''} />
      <EnableNotifications />
      <a href="/sign" className="card row small" style={{ textDecoration: 'none' }}>
        <span>🪧 Print counter sign · shop code <b>{s?.shop_code}</b></span>
        <span className="muted">→</span>
      </a>
    </main>
  );
}

import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { asVoice } from '@/lib/voice';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import SettingsForm from '@/components/SettingsForm';
import EnableNotifications from '@/components/EnableNotifications';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { user, m } = await requireOwner();
  const { data: s } = await createAdmin()
    .from('sellers')
    .select('voice_lang, email_summary, shop_code')
    .eq('id', m.sellerId)
    .maybeSingle();

  return (
    <main className="wrap stack">
      <div className="row">
        <div className="brand"><span className="dot" /> {m.businessName}</div>
        <SignOutButton />
      </div>
      <OwnerTabs active="/settings" />
      <SettingsForm voice={asVoice(s?.voice_lang)} emailSummary={s?.email_summary ?? true} email={user.email ?? ''} />
      <EnableNotifications />
      <a href="/sign" className="card row small" style={{ textDecoration: 'none' }}>
        <span>🪧 Print counter sign · shop code <b>{s?.shop_code}</b></span>
        <span className="muted">→</span>
      </a>
    </main>
  );
}

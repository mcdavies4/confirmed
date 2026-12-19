import { requireOwner } from '@/lib/membership';
import { createAdmin } from '@/lib/supabase/admin';
import { asVoice } from '@/lib/voice';
import OwnerTabs from '@/components/OwnerTabs';
import SignOutButton from '@/components/SignOutButton';
import SettingsForm from '@/components/SettingsForm';
import EnableNotifications from '@/components/EnableNotifications';
import CountersManager, { type CounterItem } from '@/components/CountersManager';
import PlanCard from '@/components/PlanCard';
import { pricingConfig } from '@/lib/pricing';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const { user, m } = await requireOwner();
  const { data: s } = await createAdmin()
    .from('sellers')
    .select('voice_lang, email_summary, shop_code, provider, plan_until, payout_mode')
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
      <a className="card row" href="/how-to" style={{ textDecoration: 'none', color: 'inherit' }}>
        <span><b>▶ How to set up Konfam</b><br /><span className="small muted">3-minute video: how you sell, cashiers, counter screen, first payment</span></span>
        <span className="muted">›</span>
      </a>
      {s?.provider === 'bachs' && (
        <PlanCard
          planUntil={s.plan_until ?? null}
          priceKobo={pricingConfig('bachs').planMonthlyKobo}
          payoutMode={s.payout_mode === 'manual' ? 'manual' : 'nightly'}
          notice={plan ?? null}
        />
      )}
      <CountersManager initial={(counters ?? []) as CounterItem[]} />
      <SettingsForm voice={asVoice(s?.voice_lang)} emailSummary={s?.email_summary ?? true} email={user.email ?? ''} />
      <EnableNotifications />
      <a href="/sign" className="card row small" style={{ textDecoration: 'none' }}>
        <span>🪧 Print counter sign · shop code <b>{s?.shop_code}</b></span>
        <span className="muted">→</span>
      </a>
      <div className="card stack" style={{ gap: 6 }}>
        <b>Help &amp; support</b>
        <span className="small muted">We reply fast. Tell us your shop name and what happened.</span>
        <a className="small" href="mailto:support@konfam.xyz?subject=Konfam%20help">✉️ support@konfam.xyz</a>
        {process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP && (
          <a className="small" href={`https://wa.me/${process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp +{process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP}</a>
        )}
      </div>
      <p className="small muted center" style={{ marginTop: 18 }}>
        <a href="/privacy">Privacy policy</a> · <a href="/delete-account">Delete my account</a>
      </p>
    </main>
  );
}

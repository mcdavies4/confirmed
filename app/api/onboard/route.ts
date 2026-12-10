import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { createConnectedAccount, createAccountOnboardingLink, getConnectedAccountCapabilities, setAccountFeePreference, ensurePlatformReady } from '@/lib/bachs';
import { getMembership } from '@/lib/membership';
import { getDeviceId, newBusinessBlocked } from '@/lib/devices';

export async function POST(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const businessName = String(body.businessName ?? '').trim().slice(0, 60);
  const contactEmail = String(body.contactEmail ?? user.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return NextResponse.json({ error: 'Enter a valid email address for the business owner.' }, { status: 400 });
  if (contactEmail.includes('+')) return NextResponse.json({ error: "Bachs does not accept email aliases containing +. Use the owner’s normal email address." }, { status: 400 });
  const entityType = body.entityType === 'company' ? 'company' : 'individual';
  const admin = createAdmin();
  const existingMembership = await getMembership(user);
  if (existingMembership && existingMembership.role !== 'owner') {
    return NextResponse.json({ error: 'Only a business owner can connect a Bachs payment account.' }, { status: 403 });
  }

  const { data: existingSeller } = await admin.from('sellers').select('id, business_name, bachs_account_id, bachs_entity_type').eq('id', user.id).maybeSingle();
  if (!existingSeller && !businessName) return NextResponse.json({ error: 'Enter your business name.' }, { status: 400 });
  if (!existingSeller && await newBusinessBlocked(await getDeviceId())) {
    return NextResponse.json({ error: 'This phone was recently used as a cashier at another business. Ask that owner to release it, or contact support.' }, { status: 403 });
  }

  try {
    const platform = await ensurePlatformReady();
    let accountId = existingSeller?.bachs_account_id ?? null;
    let savedEntityType = (existingSeller?.bachs_account_id ? existingSeller.bachs_entity_type : entityType) as 'individual' | 'company';
    if (!accountId) {
      const account = await createConnectedAccount({
        email: contactEmail,
        businessName: existingSeller?.business_name ?? businessName,
        entityType: savedEntityType,
        idempotencyKey: user.id,
        cardEnabled: platform.cardEnabled,
      });
      accountId = account.id;
      const capabilities = account.capabilities ?? {};
      const shopCode = String(Math.floor(10000 + Math.random() * 90000));
      if (existingSeller) {
        const { error } = await admin.from('sellers').update({
          bachs_account_id: accountId,
          bachs_payment_model: 'destination',
          bachs_connected_at: new Date().toISOString(),
          bachs_contact_email: contactEmail,
          bachs_entity_type: savedEntityType,
          bachs_onboarding_status: 'pending',
          bachs_bank_transfer_status: capabilities.bank_transfer?.status ?? 'pending',
          bachs_card_status: platform.cardEnabled ? capabilities.ngn_card_collection?.status ?? 'pending' : 'disabled',
          bachs_payouts_status: capabilities.payouts?.status ?? 'pending',
          bachs_transfers_status: capabilities.transfers?.status ?? 'pending',
        }).eq('id', user.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await admin.from('sellers').insert({
          id: user.id,
          business_name: businessName,
          shop_code: shopCode,
          bachs_account_id: accountId,
          bachs_connected_at: new Date().toISOString(),
          bachs_contact_email: contactEmail,
          bachs_entity_type: savedEntityType,
          bachs_onboarding_status: 'pending',
          bachs_bank_transfer_status: capabilities.bank_transfer?.status ?? 'pending',
          bachs_card_status: platform.cardEnabled ? capabilities.ngn_card_collection?.status ?? 'pending' : 'disabled',
          bachs_payouts_status: capabilities.payouts?.status ?? 'pending',
        });
        if (error) throw new Error(error.message);
      }
    }

    if (accountId) {
      const feeAccount = await setAccountFeePreference(accountId);
      if (feeAccount.fee_handling && feeAccount.fee_handling !== 'account_pays_fee') {
        throw new Error('Bachs did not confirm merchant-paid processing fees. Please contact Bachs support before accepting payments.');
      }
      if (!platform.cardEnabled && existingSeller) {
        const { error } = await admin.from('sellers').update({ bachs_card_status: 'disabled' }).eq('id', user.id);
        if (error) throw new Error(error.message);
      }
      try {
        const capabilityList = await getConnectedAccountCapabilities(accountId);
        const bank = capabilityList.items?.find((c) => c.name === 'bank_transfer')?.status ?? 'pending';
        const payouts = capabilityList.items?.find((c) => c.name === 'payouts')?.status ?? 'pending';
        const transfers = capabilityList.items?.find((c) => c.name === 'transfers')?.status ?? 'pending';
        const card = platform.cardEnabled ? capabilityList.items?.find((c) => c.name === 'ngn_card_collection')?.status ?? 'pending' : 'disabled';
        await admin.from('sellers').update({ bachs_bank_transfer_status: bank, bachs_payouts_status: payouts, bachs_transfers_status: transfers, bachs_card_status: card }).eq('id', user.id);
      } catch { /* The capability.updated webhook will fill these fields if the API read is not available yet. */ }
    }
    const origin = process.env.APP_URL || new URL(request.url).origin;
    const link = await createAccountOnboardingLink(accountId, origin);
    return NextResponse.json({ ok: true, url: link.url, accountId });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

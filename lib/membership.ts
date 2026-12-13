import { cache } from 'react';
import type { User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { createAdmin } from '@/lib/supabase/admin';
import { getUser } from '@/lib/supabase/server';

export type Membership =
  | { role: 'owner'; sellerId: string; businessName: string; displayName: string }
  | { role: 'cashier'; sellerId: string; businessName: string; displayName: string; staffId: string }
  | { role: 'disabled'; sellerId: string; businessName: string; displayName: string };

type StaffRow = {
  id: string;
  seller_id: string;
  name: string;
  active: boolean;
  user_id: string | null;
  sellers: { business_name: string } | { business_name: string }[] | null;
};

function bizName(s: StaffRow['sellers']) {
  if (!s) return 'Business';
  return Array.isArray(s) ? s[0]?.business_name ?? 'Business' : s.business_name;
}

/** Owner if they created a business; cashier if an owner added their email. Claims invites on first sign-in. */
export const getMembership = cache(async (user: User): Promise<Membership | null> => {
  const admin = createAdmin();

  const { data: seller } = await admin.from('sellers').select('id, business_name').eq('id', user.id).maybeSingle();
  if (seller) return { role: 'owner', sellerId: seller.id, businessName: seller.business_name, displayName: 'Owner' };

  const cols = 'id, seller_id, name, active, user_id, sellers(business_name)';
  let { data: staff } = await admin
    .from('staff')
    .select(cols)
    .eq('user_id', user.id)
    .order('active', { ascending: false })
    .limit(1)
    .maybeSingle<StaffRow>();

  if (!staff && user.email) {
    const { data: invite } = await admin
      .from('staff')
      .select(cols)
      .is('user_id', null)
      .eq('email', user.email.toLowerCase())
      .order('invited_at', { ascending: false })
      .limit(1)
      .maybeSingle<StaffRow>();
    if (invite) {
      await admin.from('staff').update({ user_id: user.id, joined_at: new Date().toISOString() }).eq('id', invite.id);
      staff = { ...invite, user_id: user.id };
    }
  }

  if (!staff) return null;
  const base = { sellerId: staff.seller_id, businessName: bizName(staff.sellers), displayName: staff.name };
  return staff.active ? { role: 'cashier', staffId: staff.id, ...base } : { role: 'disabled', ...base };
});

/** For server pages: signed in + has a business (owner or active cashier). */
export async function requireMember() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const m = await getMembership(user);
  if (!m) redirect('/onboarding');
  return { supabase, user, m };
}

export async function requireOwner() {
  const r = await requireMember();
  if (r.m.role !== 'owner') redirect('/dashboard');
  return r as typeof r & { m: Extract<Membership, { role: 'owner' }> };
}

/** For API routes. */
export async function apiMember() {
  const { supabase, user } = await getUser();
  if (!user) return { error: 'Sign in first', status: 401 as const };
  const m = await getMembership(user);
  if (!m) return { error: 'Finish setup first', status: 400 as const };
  if (m.role === 'disabled') return { error: 'Your access has been removed', status: 403 as const };
  return { supabase, user, m };
}

import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { resolveAccount } from '@/lib/paystack';
import { createAdmin } from '@/lib/supabase/admin';
import { rateLimited, tooMany } from '@/lib/rateLimit';
import { newShopProvider } from '@/lib/env';

export async function GET(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  // Looking up who owns a bank account is only for an owner setting up their payout bank (the Paystack sign-up form),
  // so it is limited to that and to a handful of lookups, to stop anyone using it to unmask strangers' accounts.
  const { data: owner } = await createAdmin().from('sellers').select('id').eq('id', user.id).maybeSingle();
  if (!owner && newShopProvider() !== 'paystack') return NextResponse.json({ error: 'Only shop owners can check a bank account' }, { status: 403 });
  if (rateLimited(`resolve:${user.id}`, 10, 10 * 60_000)) return tooMany();

  const url = new URL(request.url);
  const accountNumber = url.searchParams.get('account_number') ?? '';
  const bankCode = url.searchParams.get('bank_code') ?? '';
  if (!/^\d{10}$/.test(accountNumber) || !bankCode) {
    return NextResponse.json({ error: 'Enter a 10-digit account number and choose a bank' }, { status: 400 });
  }

  try {
    const r = await resolveAccount(accountNumber, bankCode);
    return NextResponse.json({ account_name: r.account_name });
  } catch {
    return NextResponse.json({ error: 'Account not found. Check the number and bank.' }, { status: 404 });
  }
}

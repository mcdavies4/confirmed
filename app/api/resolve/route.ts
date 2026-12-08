import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { resolveAccount } from '@/lib/paystack';

export async function GET(request: Request) {
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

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

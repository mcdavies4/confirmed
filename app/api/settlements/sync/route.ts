import { NextResponse } from 'next/server';
import { apiMember } from '@/lib/membership';
import { syncSettlements } from '@/lib/settlements';

export const maxDuration = 30;

export async function POST() {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  const r = await syncSettlements(auth.m.sellerId, { force: true });
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}

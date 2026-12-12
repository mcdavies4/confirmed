import { NextResponse } from 'next/server';
import { listBanks } from '@/lib/bachs';

export const revalidate = 86400; // bank list changes rarely

export async function GET() {
  try {
    return NextResponse.json({ banks: await listBanks() }, { headers: { 'Cache-Control': 's-maxage=86400, stale-while-revalidate=3600' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, banks: [] }, { status: 502 });
  }
}

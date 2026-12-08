import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';

// Public status for the buyer's link. Returns status only — no payer details.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data } = await createAdmin().from('sales').select('status').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ status: data.status }, { headers: { 'Cache-Control': 'no-store' } });
}

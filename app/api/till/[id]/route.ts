import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

const UNDO_MINUTES = 10;

// Undo a mistaken cash/POS entry: cashier within 10 minutes, owner any time before close.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdmin();
  const { data: e } = await admin.from('till_entries').select('id, seller_id, created_by, created_at').eq('id', id).maybeSingle();
  if (!e || e.seller_id !== auth.m.sellerId) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const isOwner = auth.m.role === 'owner';
  const fresh = Date.now() - Date.parse(e.created_at) < UNDO_MINUTES * 60_000;
  if (!isOwner && (e.created_by !== auth.user.id || !fresh)) {
    return NextResponse.json({ error: `You can only undo your own entry within ${UNDO_MINUTES} minutes. Ask the owner.` }, { status: 403 });
  }

  await admin.from('till_entries').delete().eq('id', id);
  return NextResponse.json({ ok: true });
}

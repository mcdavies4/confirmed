import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/admin';
import { apiMember } from '@/lib/membership';

export async function POST(request: Request) {
  const auth = await apiMember();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.m.role !== 'owner') return NextResponse.json({ error: 'Owner only' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const update: { voice_lang?: string; email_summary?: boolean; payout_mode?: string } = {};
  if (body.voice_lang === 'en' || body.voice_lang === 'pcm') update.voice_lang = body.voice_lang;
  if (typeof body.email_summary === 'boolean') update.email_summary = body.email_summary;
  if (body.payout_mode === 'nightly' || body.payout_mode === 'manual') update.payout_mode = body.payout_mode;
  if (!Object.keys(update).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  const { error } = await createAdmin().from('sellers').update(update).eq('id', auth.m.sellerId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

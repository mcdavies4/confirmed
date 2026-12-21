import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdmin } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/summary';
import { rateLimited, tooMany } from '@/lib/rateLimit';

const SUPPORT = process.env.SUPPORT_EMAIL || 'the36thltd@outlook.com';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Signed-in user asks for account deletion (Google Play requirement). Emails support and confirms to the user.
export async function POST() {
  const { user } = await getUser();
  if (!user?.email) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (rateLimited(`delreq:${user.id}`, 2, 60 * 60_000)) return tooMany();

  const admin = createAdmin();
  const [{ data: seller }, { data: staff }] = await Promise.all([
    admin.from('sellers').select('business_name, bachs_account_id').eq('id', user.id).maybeSingle(),
    admin.from('staff').select('seller_id, name').eq('user_id', user.id).maybeSingle(),
  ]);
  const role = seller ? `Owner of "${seller.business_name}" (Bachs ${seller.bachs_account_id ?? '—'})` : staff ? `Staff (${staff.name ?? ''}) at seller ${staff.seller_id}` : 'No shop';

  try {
    await sendEmail(
      SUPPORT,
      `Account deletion request: ${user.email}`,
      `<p><b>Account deletion request</b></p><p>Email: ${esc(user.email)}<br>User ID: ${user.id}<br>${esc(role)}<br>Requested: ${new Date().toISOString()}</p><p>Complete within 30 days. Keep payment records only as long as law requires.</p>`
    );
    await sendEmail(
      user.email,
      'We received your Konfam account deletion request',
      `<p>Hi,</p><p>We received a request to delete the Konfam account for <b>${esc(user.email)}</b>. We will finish within 30 days and email you when it's done.</p><p>Payment records we must keep by law are kept only as long as required. If you didn't ask for this, reply to this email straight away.</p><p>— Konfam</p>`
    );
  } catch (e) {
    return NextResponse.json({ error: `Could not send: ${(e as Error).message}. Email ${SUPPORT} instead.` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

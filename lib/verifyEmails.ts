import { sendEmail, ownerEmail } from '@/lib/summary';
import { emailAdmins } from '@/lib/payoutAlerts';

type Status = 'active' | 'checking' | 'needs_info' | 'rejected' | string;

const appUrl = () => process.env.APP_URL || 'https://www.konfam.xyz';
const support = () => process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function layout(title: string, paras: string[], cta?: { label: string; href: string }) {
  const help = support()
    ? `<p style="color:#6b7280;font-size:14px">Questions? WhatsApp us on <a href="https://wa.me/${support()}" style="color:#16a34a">+${support()}</a> or email <a href="mailto:support@konfam.xyz" style="color:#16a34a">support@konfam.xyz</a>.</p>`
    : `<p style="color:#6b7280;font-size:14px">Questions? Email <a href="mailto:support@konfam.xyz" style="color:#16a34a">support@konfam.xyz</a>.</p>`;
  return `<div style="background:#f2fbf5;padding:24px 12px;font-family:Inter,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;padding:28px;border:1px solid #d1e7da">
    <div style="font-weight:900;font-size:20px;color:#0b1f17;margin-bottom:18px"><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#22c55e;margin-right:8px"></span>Konfam</div>
    <h1 style="font-size:24px;line-height:1.25;color:#0b1f17;margin:0 0 14px">${esc(title)}</h1>
    ${paras.map((p) => `<p style="font-size:16px;line-height:1.55;color:#1f2937;margin:0 0 12px">${p}</p>`).join('')}
    ${cta ? `<p style="margin:22px 0"><a href="${cta.href}" style="background:#22c55e;color:#052e16;font-weight:800;text-decoration:none;padding:14px 22px;border-radius:12px;display:inline-block">${esc(cta.label)}</a></p>` : ''}
    ${help}
  </div></div>`;
}

/** One email per change of verification status. Called only after the status change was claimed in the database. */
export async function sendVerificationEmail(o: { sellerId: string; business: string; from: Status | null; to: Status }) {
  const email = await ownerEmail(o.sellerId).catch(() => null);
  const url = appUrl();
  const shop = esc(o.business);
  let subject = '';
  let html = '';

  if (o.to === 'active') {
    subject = `✅ ${o.business} is verified. You can take payments now`;
    html = layout(`${o.business} is verified`, [
      `Good news. Bachs, our payment partner, has approved <b>${shop}</b>. You can take transfer payments with Konfam from now on.`,
      '<b>Next:</b> open Konfam, make a ₦100 test sale and pay it from your own bank app. Wait for the ka-ching, then you know it works.',
      'Your money goes to your payout bank every night at 10pm. Add it on the Money page if you haven’t yet.',
    ], { label: 'Open Konfam', href: `${url}/dashboard` });
  } else if (o.to === 'checking') {
    subject = `We’re checking ${o.business}`;
    html = layout('Your details are in. Bachs is checking them now', [
      `Thanks for verifying <b>${shop}</b>. Bachs, our licensed payment partner, has a person check every new business before it can take payments. Licensed payment companies in Nigeria must do this, and it protects your money.`,
      '<b>How long?</b> Bachs doesn’t give a fixed time. Some businesses are approved the same day; some take longer, especially if your BVN name doesn’t match exactly.',
      '<b>You don’t need to do anything.</b> We’ll email you the moment you’re approved. Meanwhile you can add your payout bank, your cashiers and your counter screen, so you’re ready to sell.',
    ], { label: 'Finish setting up', href: `${url}/dashboard` });
  } else if (o.to === 'needs_info' && o.from === 'checking') {
    subject = `Bachs needs a bit more information for ${o.business}`;
    html = layout('One more step to get verified', [
      `Bachs has asked for more information before it can approve <b>${shop}</b>. It’s usually a clearer ID photo, a selfie, or a detail that didn’t match your BVN.`,
      'Open Konfam and tap <b>Start</b> on <b>Verify your business</b>. Bachs shows exactly what it needs.',
    ], { label: 'See what’s needed', href: `${url}/dashboard` });
  } else if (o.to === 'rejected') {
    subject = `We couldn’t verify ${o.business}`;
    html = layout('Bachs couldn’t verify this business', [
      `Sorry. Bachs wasn’t able to approve <b>${shop}</b>, so it can’t take payments through Konfam yet.`,
      'Message us and we’ll find out why and what you can do next.',
    ]);
  } else {
    return; // no email for other changes
  }

  if (email) await sendEmail(email, subject, html).catch((e) => console.error('[verify email]', (e as Error).message));
  if (o.to === 'active' || o.to === 'rejected') {
    await emailAdmins(`${o.to === 'active' ? 'Shop verified' : 'Shop rejected'}: ${o.business}`, [
      `${o.business} is now ${o.to === 'active' ? 'verified by Bachs and can take payments' : 'rejected by Bachs'}.`,
      email ? `Owner: ${email}` : 'Owner email not found.',
    ]);
  }
}

import { createAdmin } from '@/lib/supabase/admin';
import { getSetup, type SetupStep } from '@/lib/setup';
import { ownerEmail, sendEmail } from '@/lib/summary';
import { layout } from '@/lib/verifyEmails';

// Onboarding coach: on these days after signup, a shop that is still stuck gets one email about its next step.
// No state to store: the daily cron hits each day number once, so each shop gets at most 5 nudges in its first month.
export const NUDGE_DAYS = [1, 3, 7, 14, 30];
const ORDER: SetupStep['key'][] = ['verify', 'bank', 'alerts', 'test'];

const appUrl = () => process.env.APP_URL || 'https://www.konfam.xyz';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const lagosDay = (d: Date) => Math.floor((d.getTime() + 3600_000) / 86_400_000); // whole days in Lagos time (UTC+1)

export type Nudge = { sellerId: string; business: string; day: number; step: SetupStep['key'] };

/** The one step to nudge about, or null when the shop is set up, under review with nothing else to do, or rejected. */
export function nextStep(steps: SetupStep[], bachsStatus: string | null): SetupStep['key'] | null {
  if (bachsStatus === 'rejected') return null;
  for (const key of ORDER) {
    const s = steps.find((x) => x.key === key);
    if (!s || s.done) continue;
    if (key === 'verify' && bachsStatus === 'checking') continue; // waiting on Bachs, not on them
    if (key === 'test' && !steps.find((x) => x.key === 'verify')?.done) return null; // can't sell until verified
    return key;
  }
  return null;
}

export async function findNudges(now = new Date(), anyDay = false): Promise<Nudge[]> {
  const { data: sellers } = await createAdmin()
    .from('sellers')
    .select('id, business_name, created_at, bachs_status, email_summary')
    .limit(5000);
  const today = lagosDay(now);
  const out: Nudge[] = [];
  for (const s of sellers ?? []) {
    if (s.email_summary === false) continue; // owner turned Konfam emails off
    const day = today - lagosDay(new Date(s.created_at));
    if (!anyDay && !NUDGE_DAYS.includes(day)) continue;
    const step = nextStep(await getSetup(s.id), s.bachs_status ?? null);
    if (step) out.push({ sellerId: s.id, business: s.business_name, day, step });
  }
  return out;
}

function message(n: Nudge) {
  const shop = esc(n.business);
  const url = appUrl();
  const later = n.day >= 7;
  switch (n.step) {
    case 'verify':
      return {
        subject: later ? `${n.business} still can't take payments yet` : `One step to start taking payments, ${n.business}`,
        html: layout('Get verified to start collecting payments', [
          `<b>${shop}</b> is almost ready. Before anyone can pay you through Konfam, Bachs, our licensed payment partner, needs a quick BVN and ID check.`,
          'It takes about 3 minutes: your BVN, then a selfie or ID photo. A person at Bachs then reviews it, and we email you the moment you’re approved.',
        ], { label: 'Verify my business', href: `${url}/dashboard` }),
      };
    case 'bank':
      return {
        subject: `Where should we send your money, ${n.business}?`,
        html: layout('Add your payout bank', [
          `<b>${shop}</b> doesn’t have a payout bank yet. That’s where your money goes every night, to OPay, Moniepoint or any Nigerian bank.`,
          'Open Konfam, go to <b>Money</b>, pick your bank and type your 10-digit account number. Takes a minute.',
        ], { label: 'Add my bank', href: `${url}/money` }),
      };
    case 'alerts':
      return {
        subject: `Turn on payment alerts so your phone rings, ${n.business}`,
        html: layout('Hear every payment', [
          `Payment alerts are off for <b>${shop}</b>. Turn them on and your phone rings and says the amount the moment real money lands, even when Konfam is closed.`,
          'Open Konfam, tap <b>Turn on payment alerts</b> in your setup list, then tap <b>Allow</b>. You’ll hear a test ka-ching.',
        ], { label: 'Turn on alerts', href: `${url}/dashboard#alerts` }),
      };
    default:
      return {
        subject: `Try a ₦100 test sale, ${n.business}`,
        html: layout('Hear your first ka-ching', [
          `<b>${shop}</b> is ready to take payments. The best way to trust it is to try it once yourself.`,
          'Open Konfam, tap <b>Take payment</b>, type <b>100</b> and tap <b>Charge</b>. Pay it from your own bank app, then wait for the green screen and the ka-ching.',
          'After that, use it with real customers. And remember: no ping, no money. Only release goods when Konfam confirms.',
        ], { label: 'Make a test sale', href: `${url}/dashboard` }),
      };
  }
}

export async function sendNudge(n: Nudge) {
  const to = await ownerEmail(n.sellerId);
  if (!to) return false;
  const m = message(n);
  const html = m.html.replace('</div></div>', '<p style="color:#9ca3af;font-size:12px;margin-top:18px">Turn off Konfam emails in Konfam → Settings.</p></div></div>');
  await sendEmail(to, m.subject, html);
  return true;
}

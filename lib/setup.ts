import { createAdmin } from '@/lib/supabase/admin';

export type SetupStep = {
  key: 'verify' | 'bank' | 'alerts' | 'cashier' | 'counter' | 'test';
  title: string;
  hint: string;
  done: boolean;
  action: { label: string; href: string } | null;
  clip: string | null; // /public clip shown by "Show me"
  howto: string[]; // short written steps for the "Show me" sheet
  skippable?: string; // label for "skip" (owner works alone, no spare phone)
};

/** Where the owner is in setting up the shop. Each step ticks itself from real data. */
export async function getSetup(sellerId: string): Promise<SetupStep[]> {
  const admin = createAdmin();
  const [{ data: s }, staff, counters, paid, fcm, web] = await Promise.all([
    admin.from('sellers').select('provider, bachs_ready, bachs_status, account_number').eq('id', sellerId).maybeSingle(),
    admin.from('staff').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId),
    admin.from('counters').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId).not('paired_at', 'is', null),
    admin.from('sales').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId).eq('status', 'paid'),
    admin.from('fcm_tokens').select('id', { count: 'exact', head: true }).eq('user_id', sellerId),
    admin.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', sellerId),
  ]);
  const alertsOn = (fcm.count ?? 0) + (web.count ?? 0) > 0;
  const bachs = s?.provider === 'bachs';
  const verified = !bachs || !!s?.bachs_ready;
  const status = s?.bachs_status;

  return [
    {
      key: 'verify',
      title: 'Get verified',
      hint: verified
        ? 'Bachs has switched on payments for you.'
        : status === 'rejected'
          ? 'Bachs could not verify these details. Tap Need help.'
          : status === 'checking'
            ? 'Your details are in. A person at Bachs checks every new account, so it can take a while. We’ll email you the moment you’re approved. Set up the steps below meanwhile.'
              : 'Your BVN, NIN and a selfie with Bachs, our payment partner. No CAC needed for individuals. About 3 minutes, then Bachs reviews it. We’ll email you when you’re approved.',
      done: verified,
      action: verified ? null : status === 'checking' ? { label: 'Check again', href: '/api/bachs/refresh' } : status === 'rejected' ? null : { label: 'Start', href: '/api/bachs/onboarding-link' },
      clip: null,
      howto: [
        'Tap Start. Bachs opens on a secure page.',
        'Enter your BVN, then take the selfie or ID check when asked.',
        'When Bachs sends you back to Konfam, a person at Bachs reviews your business. There’s no fixed time.',
        'We email you the moment you’re approved, and this step ticks itself. You can add your bank, cashier and counter while you wait.',
      ],
    },
    {
      key: 'bank',
      title: 'Add your payout bank',
      hint: s?.account_number ? `Money pays out to the account ending ${String(s.account_number).slice(-4)}.` : 'Where your money goes every night. OPay, Moniepoint or any bank.',
      done: !!s?.account_number || !bachs,
      action: { label: s?.account_number ? 'View' : 'Add bank', href: '/money' },
      clip: null,
      howto: [
        'Open the Money tab.',
        'Under Payout bank, search your bank and type your 10-digit account number.',
        'Tap Save payout bank. The account name must match your business or BVN name.',
        'Bachs checks a new bank once before the first payout. Your sales still work while it checks.',
      ],
    },
    {
      key: 'alerts',
      title: 'Turn on payment alerts',
      hint: 'So your phone rings for every payment, even when Konfam is closed. Plays a test sound.',
      done: alertsOn,
      action: { label: 'Turn on alerts', href: '#alerts' },
      clip: null,
      howto: [
        'Tap Turn on alerts, then tap Allow when your phone asks.',
        'You hear the ka-ching test sound. Turn your phone volume up if it was quiet.',
        'Keep Konfam allowed to send notifications in your phone settings.',
      ],
    },
    {
      key: 'cashier',
      title: 'Add a cashier',
      hint: 'So every sale shows who took it. Skip if you sell alone.',
      done: (staff.count ?? 0) > 0,
      action: { label: 'Add cashier', href: '/staff' },
      clip: '/howto-cashier',
      howto: [
        "Open Staff. Type the cashier's name and email, then tap Add cashier.",
        'Show them the QR (or tap Send invite) — it opens Konfam with their email filled in.',
        'On their phone they tap Continue and type the 6-digit code from their email.',
      ],
      skippable: 'I sell alone',
    },
    {
      key: 'counter',
      title: 'Pair a counter screen',
      hint: 'A spare phone facing the customer. Optional but stops "show me the number" wahala.',
      done: (counters.count ?? 0) > 0,
      action: { label: 'Add screen', href: '/settings' },
      clip: '/howto-counter',
      howto: [
        'Open ⚙︎ Settings → Counter screens. Name it (e.g. Front till) and tap Add counter screen.',
        'On the spare phone, open the camera and scan the QR (or open konfam.xyz/counter and type the code).',
        'Tap "Tap to start" so it can make sound and stay awake.',
      ],
      skippable: 'No spare phone',
    },
    {
      key: 'test',
      title: 'Make a ₦100 test sale',
      hint: 'Pay it from your own phone and hear the ka-ching. Then you know it works.',
      done: (paid.count ?? 0) > 0,
      action: verified ? { label: 'Make test sale', href: '#new-sale' } : null,
      clip: '/howto-sale',
      howto: [
        'Under Take payment, type 100 and tap Create sale.',
        'Transfer ₦100 from your own bank app to the account number shown.',
        'Wait for the green screen and the ka-ching. Only release goods after that.',
      ],
    },
  ];
}

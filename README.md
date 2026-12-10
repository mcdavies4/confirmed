# Confirmed

No more fake alerts. Each sale gets its own one-time account number from Paystack ("Pay with Transfer").
The seller's phone turns green and **says the amount out loud** only after Paystack confirms the money landed.
Money settles straight to the seller's bank through a Paystack subaccount, so Confirmed never holds funds.

**Stack:** Next.js 15 (App Router) · Supabase (auth, Postgres, Realtime) · Paystack · deploys on Vercel.

## How it works

1. Seller signs in with an email link, enters business name and bank, and the account name is resolved.
   This creates a Paystack **subaccount**.
2. **New sale:** `POST /charge` with `bank_transfer` returns a temporary account number for that exact amount.
   The `subaccount` and `bearer` fields route the money to the seller.
3. Paystack sends `charge.success` to `/api/paystack/webhook`. The handler checks the signature and
   **re-verifies** the payment with `/transaction/verify` before marking the sale `paid`.
4. The sale screen gets the update through Supabase Realtime (polling every 4s is the fallback). It plays a chime,
   then speaks "5,000 naira received from Chidi Okafor" twice.
5. A **Share link** (`/pay/:id`) gives online buyers the account details. The seller's phone still announces the payment.

## v0.2: Staff version

**Pitch:** your cashier can confirm payments without your bank app, and you see every naira by staff member.

| | Owner | Cashier |
|---|---|---|
| Create sales, green screen + voice alert | ✓ | ✓ |
| See sales | All staff | Only their own |
| Daily total | Whole business | Their own |
| Bank details, staff list, reports, CSV | ✓ | ✗ |
| Push alert on phone for every payment | ✓ (even when away) | — |

- **Adding staff:** go to Staff, then Add cashier (name and email), then Send invite. The cashier signs in at `/login`
  with that email and is linked to the business automatically. **Turn off** removes their access instantly.
- **Owner alerts:** tap "Turn on payment alerts" on the dashboard to get a web push for each payment, saying who took it.
  While the dashboard is open, the owner's phone also says cashiers' payments out loud. On iPhone, Confirmed has to be
  added to the Home Screen first (iOS 16.4+).
- **Reports:** pick a date to see each cashier's confirmed total, how many sales weren't paid, the full list, and a
  CSV download. At close, each cashier's Confirmed figure is exactly what they should account for.
- **Security:** row-level security means a cashier can't read another cashier's sales even from the API.

## v0.9: Pay another way (card, USSD, bank app)

- On `/pay/:id` and each split-bill share, the customer can tap **"💳 Pay with card, USSD or bank app instead"**.
- The server calls Paystack `POST /transaction/initialize` for the same amount, with the same `subaccount`, `bearer`
  and capped `transaction_charge`, and channels `card`, `ussd` and `bank`. Each sale gets one checkout, which is reused
  if the customer taps twice.
- The checkout reference is stored as `sales.alt_reference`. The webhook and `settleSale` accept either reference, so
  the green screen, voice, owner push, receipt and settlement linking all work the same way. `paid_channel` records
  how the customer paid, and the receipt shows it.
- On returning from checkout, the page asks Paystack for the result straight away.
- The customer still can't fake it, because only Paystack's confirmation turns the screen green.

## v0.8: Counter screens (customer-facing display)

- **Pairing:** the owner goes to ⚙︎ Settings → **Add counter screen** and gets a one-time code (e.g. `K7P-4QX`,
  valid for 15 minutes). On any Android phone or tablet, open `/counter` and enter the code. The device stores a
  random token (only its SHA-256 hash is kept in the database). It has no staff login and sees only what a customer
  could see.
- **Choosing a screen:** cashiers pick a counter screen on the sale form. The choice is remembered on their phone and
  picked automatically if there's only one screen. Creating a sale or split bill points that counter at it.
- **Display:**
  - **Idle:** "Pay by transfer here" and "Only pay to an account shown on this screen".
  - **Sale:** large amount, bank, account number, countdown and a QR to `/pay/:id`.
  - **Split bill:** progress bar and a QR to `/b/:id`.
  - **Paid:** a green screen that speaks in the shop's voice language and shows a receipt QR for 30 seconds.
  - **Rejected:** a red warning.
- **Updates:** `/api/counter/state` is polled every 2.5s while a payment is open and every 8s when idle. Every 8th
  poll asks Paystack directly, as a fallback if a webhook is missed.
- **Device behaviour:** "Tap to start" unlocks sound, requests fullscreen and keeps the screen awake. If the
  connection drops, the screen shows a "don't accept payment" warning.
- **Owner controls:** Re-pair (unpairs the old device) or Remove at any time.

## v0.7: Receipts and settlement tracking

- **Receipts** (`/r/:id`): a public page shown only for confirmed transfers. It shows the business, shop code, amount,
  items, payer and bank, Lagos time and the Paystack reference, with save and print.
  - The green paid screen has a receipt QR and a **Share receipt** button.
  - The buyer's pay link and split-bill page show **View receipt** once their payment is confirmed.
- **Money tab** (`/money`, owner only):
  - **On its way to your bank:** confirmed transfers not yet paid out, after estimated fees.
  - **Paid into your bank:** the last 21 days.
  - **Payout list:** Paystack settlements with their status and number of sales.
  - Data comes from Paystack's `GET /settlement?subaccount=` and `GET /settlement/:id/transactions`. Each sale gets
    a `settlement_id` and `settled_at`, and shows a 🏦 badge on the dashboard.
  - Syncs when the page opens (at most every 2 minutes), on **↻ Refresh**, and before the evening email. The email
    now includes "Paystack paid ₦X into your bank today".

## v0.6: Daily till close, evening email, Pidgin voice

- **Cash and POS:** the "💵 Paid cash" and "💳 Paid by POS" buttons on the sale form record non-transfer sales. Item buttons
  work with them too. A cashier can undo their own entry within 10 minutes. The owner can remove any entry.
- **Close my till** (`/close`):
  - Totals are worked out on the server: confirmed transfers, POS and cash.
  - The cashier enters their starting float and the cash they counted, and sees whether they're balanced, short or over.
  - The owner gets a push with the result, e.g. "Aisha closed the till: ₦2,000 SHORT".
  - One close per person per day. The owner can reopen it from Reports.
  - Cash and POS can't be recorded after closing.
- **Reports:** adds cash and POS totals, all takings, the till-close table, and items sold across all payment types.
- **Evening email:** Vercel Cron runs at 21:00 UTC (22:00 Lagos) and calls `/api/cron/daily-summary`, which sends each
  owner a summary through Resend: total takings, each person's transfers, cash and POS, till-close results, warnings
  (expired sales, open bills, tills not closed) and top items.
  - It's skipped on days with no activity.
  - Owners can turn it off or "Send now" under ⚙︎ Settings.
- **Voice:** under ⚙︎ Settings, choose English or Pidgin ("₦5,000 don land from Chidi"). It applies to every till and
  the owner's phone.

## v0.5: QR codes, split bills, quick-sale items

- **QR on every sale:** the customer scans it and `/pay/:id` opens on their phone with a **Copy account number**
  button, so there's no mistyped digits and fewer wrong-amount rejections.
- **Split bill:** "👥 Split this bill" opens a bill, and the table scans one QR (`/b/:id`).
  - Each person types their share (or taps ÷2, ÷3, ÷4, ÷5) and gets their own one-time account number.
  - The cashier can also add payers on the till phone.
  - Live progress shows paid and in-flight amounts. The till announces each payment and the amount left, then
    "Bill complete".
  - The owner's push shows bill progress.
  - Shares are capped so the bill can't be overpaid. A bill allows at most 20 payers and stops taking new payers
    after 8 hours.
- **Quick-sale items:** the owner adds items and prices under the Items tab, and cashiers tap them to build the sale.
  Prices are checked on the server, so they can't be edited at the till. Reports show items sold.

## v0.4: Anti-fraud (stopping a cashier from using their own account)

The risk: a cashier opens their own Confirmed business under your shop's name and takes payments into it at your till.

- **Shop code:** every business gets a 5-digit code. It shows on every sale screen, the green "paid" screen and buyer pay links.
  Owners print a counter sign from `/sign` that tells customers to check the code.
- **Settles to:** every sale screen shows the bank account holder name and last 4 digits that the money settles to.
- **Phone tracking:** a silent `cf_device` cookie identifies each phone, and phones that take sales as a cashier are
  recorded. If one of those phones later collects for a different business, the original owner gets a push and a
  Security alert on the Staff page.
  - Such a phone can't open a new business for 30 days unless that owner releases it.
- **Owner rule:** every real sale pings the owner's phone. A sale with no ping wasn't paid to you.
- **Limit:** clearing browser data or using a new phone resets the device ID. The shop code, settles-to name and the
  owner ping still apply.

## Setup (about 20 minutes)

### 1. Supabase
- Create a project. In **SQL Editor**, run the files in `supabase/migrations/` in order: `001_init.sql`, `002_staff_push.sql`, `003_antifraud.sql`, `004_items_bills.sql`, `005_close_summary_voice.sql`, `006_receipts_settlements.sql`, `007_counters.sql`, `008_pay_another_way.sql`.
- **Authentication → URL Configuration:** set the Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback`
  (plus `http://localhost:3000/auth/callback` for local) to the Redirect URLs.
- Email provider is on by default. Add custom SMTP (for example Resend) before you have real users.

### 2. Paystack
- The business account must be live and registered (The 36th Solutions Ltd).
- **Ask Paystack support to enable "Pay with Transfer" on the Charge API** for your account. Without it, `/charge`
  won't return an account number.
- **Settings → API Keys & Webhooks:** set the webhook URL to `https://YOUR-DOMAIN/api/paystack/webhook`.

### 3. Env
Copy `.env.example` to `.env.local` and fill it in. Add the same variables to Vercel.
For owner alerts, run `npm run vapid` once and paste the two keys into `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
Never change these keys after launch, because that breaks every subscribed phone.

### 4. Run
```bash
npm install
npm run dev
```
Set `ALLOW_SIMULATE=true` locally. A **Simulate payment** button then appears so you can test the green screen and
voice alert without moving money. Keep it `false` in production.

### 5. Deploy
```bash
git init && git add . && git commit -m "Confirmed v0.1"
git remote add origin git@github.com:mcdavies4/confirmed.git
git push -u origin main
```
Import the repo into Vercel, add the env vars, and deploy.

## Money

- `PLATFORM_FEE_PERCENT` (default 0.5) is your cut. Paystack splits it into your main account automatically.
- `PAYSTACK_FEE_BEARER=subaccount` means the seller pays Paystack's fee. Set it to `account` to absorb the fee
  during a pilot.
- Another option is a flat ₦1–2k/month subscription with `PLATFORM_FEE_PERCENT=0`.

## Notes and limits

- Voice alerts need **one tap** first (a browser rule). The **Create sale** tap does this. If the page was opened cold,
  a yellow "Tap to turn on voice alert" banner appears.
- The cashier's sale screen must stay open to speak. The owner gets push alerts with the screen off.
- Sales show as expired after `SALE_EXPIRY_MINUTES` (default 30), with a 2-minute grace period for transfers
  already in flight.
- Paystack may refuse a wrong amount on a one-time account. If it accepts less than the amount due, the sale is
  marked `failed`, not `paid`.

## Next

- A counter display mode: a second phone or tablet facing the customer, showing the number large.
- An end-of-day summary emailed to the owner (Resend), using the same data as Reports.
- More than one branch per owner.


## v1.0 — Bachs replaces Paystack for new shops

Each shop is a **Bachs Connect connected account**. Sales are *direct charges*: the checkout is created as the shop
(`X-Account-Id`), money lands in the shop's own Bachs balance and pays out to the shop's own bank. Confirmed only
takes `platform_fee`. Shops created before v1.0 stay on Paystack (`sellers.provider`).

- Setup: business name → Bachs hosted onboarding (BVN, ID check, payout bank) → back to `/api/bachs/refresh`.
  Sales are blocked until `ngn_bank_transfer_payments` is active (`sellers.bachs_ready`).
- Sale: `POST /v1/checkout-sessions` (NGN, transfer + card, `platform_fee`, expiry). The one-time account number is
  fetched the way Bachs's own checkout page does it (`/v1/public/checkouts/{token}/get-quote` + `/complete`).
  **Those two calls are not in Bachs's published docs.** If they fail, the sale still works: the screen shows
  "scan to pay" and the customer pays on Bachs's hosted page.
- Confirmation: webhook `/api/bachs/webhook` (`collection.succeeded`, `checkout.completed`, account events),
  signature-checked, then the charge is re-fetched from `GET /v1/payments/{id}` before a sale turns green.
- Money page: live Bachs balance, payouts list, "Send to my bank now". Optional `BACHS_INSTANT_PAYOUT=true`.
- Migration: `supabase/migrations/009_bachs.sql`.

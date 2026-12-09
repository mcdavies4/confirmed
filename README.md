# Confirmed

Confirmed prevents fake payment alerts by creating a Bachs-hosted NGN bank-transfer checkout for each sale. The cashier's screen turns green and speaks only after a signed Bachs webhook confirms that the payment was collected. Confirmed does not receive or hold merchant collections: each checkout is created as the merchant's Bachs connected account, with Confirmed's platform fee deducted through Bachs Connect. The platform fee is credited to Confirmed’s Bachs balance on the connected charge’s settlement schedule, not necessarily at the instant of payment. Confirmed’s own Bachs platform account must also have NGN balance currency enabled so it can receive NGN platform fees. Each connected account is explicitly configured with NGN balance support and `fee_preference: org_pays`, `responsibilities.fees.collector: bachs` and `customer_bears_fee: false` on each checkout, so Bachs processing fees come from the merchant's proceeds rather than being added to the customer's amount.

**Stack:** Next.js 15 App Router · Supabase Auth/Postgres/Realtime · Bachs Connect + Checkout · Vercel.

## Payment flow

1. The owner creates a Bachs connected account from Confirmed onboarding. Bachs hosted onboarding collects identity, representative verification and payout-destination details. The account contact email must be the merchant owner’s own non-aliased email (Bachs rejects + aliases). Connected merchants receive a branded light dashboard login link from Confirmed to manage their approved payout destination.
2. Bachs must activate the connected account's `bank_transfer` and `ngn_card_collection` merchant capabilities plus the `payouts` recipient capability. NGN card checkout is offered only when NGN_CARD is enabled on the platform and Bachs reports `ngn_card_collection` as active on the merchant; bank transfer remains the required method.
3. When a cashier creates a sale, Confirmed creates a direct-charge checkout with `X-Account-Id`, a fixed NGN amount (`pricing: { currency: "NGN", name: "Confirmed sale", amount: ... }`), `NGN_BANK_TRANSFER` (and `NGN_CARD` where Bachs has activated card collection), an expiry, metadata and the Confirmed platform fee.
4. Bachs returns a hosted checkout URL. The customer opens it from the Confirmed payment link or QR and sees the available payment methods; bank transfer displays the one-time account instructions generated for that checkout.
5. Bachs sends `checkout.completed` and/or `collection.succeeded`. Confirmed validates the HMAC signature against the raw request body, deduplicates event IDs, checks the connected account and amount, and marks the sale paid. It then retrieves the payment record to store the actual Bachs fee, payment rail and payer details when available. The actual fee may not be available until settlement. A daily Vercel cron re-reads recent paid payments (with a 23-hour retry window) so `fee_paid_by` is filled once Bachs settles them.
6. Supabase Realtime updates the cashier screen. Confirmed plays the chime, speaks the amount, sends the owner push alert and creates the receipt.
7. The Money page reads the connected merchant's Bachs balances and payout schedule. Owners can enable or pause the NGN `instant` payout schedule, and open a one-time Bachs light-dashboard login link to manage their payout destination. Instant payout is opt-in from Confirmed’s Money page; the first payout may be reviewed by Bachs and external bank delivery is asynchronous. `instant` means Bachs starts a payout after eligible funds settle; first payouts may be reviewed and bank delivery is not guaranteed to be immediate.

## Bachs configuration

### 1. Platform access

- Create/verify a Bachs account for the Confirmed operating business.
- Upgrade it to a registered business and request/activate the `connect` capability. Bachs says Connect is available in sandbox after the registered-business upgrade; production requires business compliance and Bachs review.
- Create an API key with `connected_accounts:read`, `connected_accounts:write`, `payments:write`, `balance:read` and `balance:write`. The app uses connected account creation/reads, hosted account links, direct checkout sessions, balances and balance settings.
- Use an `sk_sandbox_...` key while testing. The key prefix selects the Bachs environment; use `sk_live_...` only after production approval.

### 2. Webhook

Register this HTTPS endpoint in the Bachs Developer Portal:

`https://confirmed-chi.vercel.app/api/webhooks/bachs`

Set the webhook event source to **Connect** or **All** so direct-charge events originating from connected merchant accounts are delivered. Bachs defaults new endpoints to `account`, which would not deliver the merchant events Confirmed needs. Subscribe to:

- `checkout.completed`
- `checkout.expired`
- `collection.succeeded`
- `collection.failed`
- `account.updated`
- `account.tasks_requested`
- `capability.updated`
- `payout.created`
- `payout.paid`
- `payout.failed`

Copy the endpoint signing secret into `BACHS_WEBHOOK_SECRET`. The webhook handler verifies `X-Bachs-Signature-V2` (and the legacy signature header during transition), including timestamp tolerance and constant-time signature comparison. It stores the event before acknowledging, then processes it with short internal retries; failed records can be replayed from the Bachs Developer Portal.

### 3. Vercel environment variables

Copy `.env.example` into your Vercel project settings. At minimum configure:

- `BACHS_API_KEY`
- `BACHS_WEBHOOK_SECRET`
- Supabase URL, anon key and service-role key
- `APP_URL=https://confirmed-chi.vercel.app`

Do not put the Bachs secret key in a `NEXT_PUBLIC_` variable or browser code.

## Database migration

Apply `supabase/migrations/009_bachs_provider.sql` to the Supabase project after the existing migrations. It adds Bachs connected-account fields, checkout IDs, webhook idempotency records and payout history. It keeps legacy Paystack columns and historical records for audit, but all new Confirmed payment flows use Bachs.

## Existing Paystack merchants

Existing seller records are not automatically converted. Each owner must open Confirmed → Settings → **Connect Bachs** and complete Bachs hosted onboarding. Existing historical Paystack transactions and receipts remain in Supabase; the old Paystack API/webhook integration has been removed from the active application.

## Important behaviour

- Bachs bank-transfer checkout creates a new account number per checkout and shows it on the Bachs-hosted payment page. The account number is not returned as a field for Confirmed to display in its own screen. Confirmed therefore displays a QR/link to the hosted checkout, not a raw account number.
- USSD is not enabled in this Bachs integration because the documented NGN checkout corridors are bank transfer and card. Permanent virtual accounts are not requested by this implementation. They are intended for repeat, unallocated deposits; Confirmed uses per-sale bank-transfer checkout because it ties each transfer to one order.
- A successful browser redirect is not payment proof. Only a verified Bachs webhook or a server-side checkout status lookup can confirm a sale.
- Bachs can deliver webhook events more than once. Event IDs and sale status updates are deduplicated.
- Bachs Connect must be approved for production. A valid API key alone does not activate Connect or merchant capabilities.
- Payouts are asynchronous. The `instant` schedule controls when Bachs starts payout after eligible settlement; it does not promise when the receiving bank credits the account.

## Existing product features retained

Cash/POS till entries, cashier permissions, split bills, item catalog, customer/counter QR flows, receipts, reports/CSV, push notifications, daily summary emails, voice alerts and Supabase Realtime remain part of Confirmed.

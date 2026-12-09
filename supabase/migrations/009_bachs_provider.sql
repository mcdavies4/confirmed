-- Confirmed: migrate payment infrastructure from Paystack subaccounts to Bachs Connect.
-- Legacy Paystack columns are retained for historical records, but new payments use Bachs only.
alter table public.sellers alter column bank_code drop not null;
alter table public.sellers alter column bank_name drop not null;
alter table public.sellers alter column account_number drop not null;
alter table public.sellers alter column account_name drop not null;
alter table public.sellers alter column subaccount_code drop not null;

alter table public.sellers add column if not exists bachs_account_id text unique;
alter table public.sellers add column if not exists bachs_contact_email text;
alter table public.sellers add column if not exists bachs_entity_type text not null default 'individual'
  check (bachs_entity_type in ('individual', 'company'));
alter table public.sellers add column if not exists bachs_onboarding_status text not null default 'not_started';
alter table public.sellers add column if not exists bachs_bank_transfer_status text;
alter table public.sellers add column if not exists bachs_payouts_status text;
alter table public.sellers add column if not exists bachs_card_status text;
alter table public.sellers add column if not exists bachs_connected_at timestamptz;
alter table public.sellers add column if not exists bachs_onboarding_completed_at timestamptz;

alter table public.sales add column if not exists bachs_checkout_id text;
alter table public.sales add column if not exists bachs_payment_id text;
alter table public.sales add column if not exists bachs_fee_kobo bigint;
alter table public.sales add column if not exists bachs_fee_currency text;
alter table public.sales add column if not exists bachs_fee_paid_by text check (bachs_fee_paid_by in ('merchant', 'platform'));
alter table public.sales add column if not exists bachs_fee_checked_at timestamptz;
create unique index if not exists sales_bachs_checkout_id_key on public.sales (bachs_checkout_id) where bachs_checkout_id is not null;
create unique index if not exists sales_bachs_payment_id_key on public.sales (bachs_payment_id) where bachs_payment_id is not null;

create table if not exists public.bachs_webhook_events (
  id text primary key,
  event_type text not null,
  status text not null default 'processing' check (status in ('processing', 'processed', 'failed')),
  payload jsonb not null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.bachs_webhook_events enable row level security;

create table if not exists public.bachs_payouts (
  id text primary key,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  status text not null,
  amount_kobo bigint,
  fee_kobo bigint,
  total_debited_kobo bigint,
  currency text not null default 'NGN',
  reference text,
  destination_id text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  raw_payload jsonb
);
create index if not exists bachs_payouts_seller_created_idx on public.bachs_payouts (seller_id, created_at desc);
alter table public.bachs_payouts enable row level security;
create policy "bachs payouts owner read" on public.bachs_payouts for select using (auth.uid() = seller_id);

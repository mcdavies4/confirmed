-- v1.0: Bachs as the payment provider (Bachs Connect, one connected account per shop).
-- Existing Paystack shops keep working; new shops are created on Bachs.

alter table public.sellers add column if not exists provider text not null default 'paystack';
alter table public.sellers drop constraint if exists sellers_provider_check;
alter table public.sellers add constraint sellers_provider_check check (provider in ('paystack', 'bachs'));

-- Bachs shops pick their payout bank on Bachs's own verification page, so these start empty.
alter table public.sellers alter column bank_code drop not null;
alter table public.sellers alter column bank_name drop not null;
alter table public.sellers alter column account_number drop not null;
alter table public.sellers alter column account_name drop not null;
alter table public.sellers alter column subaccount_code drop not null;

alter table public.sellers add column if not exists bachs_account_id text;
alter table public.sellers add column if not exists bachs_ready boolean not null default false;
alter table public.sellers add column if not exists bachs_status text;
alter table public.sellers add column if not exists bachs_checked_at timestamptz;
create unique index if not exists sellers_bachs_account_idx on public.sellers (bachs_account_id) where bachs_account_id is not null;

alter table public.sales add column if not exists provider text not null default 'paystack';
alter table public.sales add column if not exists checkout_id text;
alter table public.sales add column if not exists charge_id text;
alter table public.sales add column if not exists checkout_url text;
-- What the customer must actually send, if Bachs asks for more than the sale amount (fee passed on).
alter table public.sales add column if not exists pay_amount_kobo bigint;
create unique index if not exists sales_checkout_id_idx on public.sales (checkout_id) where checkout_id is not null;
create index if not exists sales_charge_id_idx on public.sales (charge_id) where charge_id is not null;

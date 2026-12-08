-- Confirmed: sellers + per-sale payments
create extension if not exists pgcrypto;

create table if not exists public.sellers (
  id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null,
  bank_code text not null,
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  subaccount_code text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  amount_kobo bigint not null check (amount_kobo >= 10000),
  note text,
  reference text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'expired', 'failed')),
  pay_bank text,
  pay_account_number text,
  pay_account_name text,
  expires_at timestamptz,
  paid_amount_kobo bigint,
  payer_name text,
  payer_bank text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists sales_seller_created_idx on public.sales (seller_id, created_at desc);

alter table public.sellers enable row level security;
alter table public.sales enable row level security;

-- Sellers can read their own profile. All writes go through the server (service role).
drop policy if exists "sellers read own" on public.sellers;
create policy "sellers read own" on public.sellers
  for select using (auth.uid() = id);

drop policy if exists "sales read own" on public.sales;
create policy "sales read own" on public.sales
  for select using (auth.uid() = seller_id);

-- Live updates on the sale screen
do $$
begin
  alter publication supabase_realtime add table public.sales;
exception when duplicate_object then null;
end $$;

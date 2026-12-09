-- Confirmed v0.7: settlement tracking (receipts need no new tables)

alter table public.sellers add column if not exists subaccount_id bigint;
alter table public.sellers add column if not exists settlements_synced_at timestamptz;

create table if not exists public.settlements (
  id bigint primary key, -- Paystack settlement id
  seller_id uuid not null references public.sellers(id) on delete cascade,
  status text,
  total_amount_kobo bigint,
  effective_amount_kobo bigint,
  total_fees_kobo bigint,
  settlement_date timestamptz,
  linked boolean not null default false,
  sales_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists settlements_seller_date_idx on public.settlements (seller_id, settlement_date desc);

alter table public.sales add column if not exists settlement_id bigint;
alter table public.sales add column if not exists settled_at timestamptz;
create index if not exists sales_settlement_idx on public.sales (settlement_id);

alter table public.settlements enable row level security;
drop policy if exists "settlements owner read" on public.settlements;
create policy "settlements owner read" on public.settlements
  for select using (auth.uid() = seller_id);

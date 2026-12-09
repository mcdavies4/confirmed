-- Confirmed v0.5: quick-sale items, split bills, item snapshots on sales

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  name text not null,
  price_kobo bigint not null check (price_kobo >= 10000),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists items_seller_idx on public.items (seller_id, active, sort);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text,
  total_kobo bigint not null check (total_kobo >= 10000),
  note text,
  items jsonb,
  status text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists bills_seller_created_idx on public.bills (seller_id, created_at desc);

alter table public.sales add column if not exists bill_id uuid references public.bills(id) on delete set null;
alter table public.sales add column if not exists items jsonb;
create index if not exists sales_bill_idx on public.sales (bill_id);

alter table public.items enable row level security; -- server only
alter table public.bills enable row level security;

drop policy if exists "bills read" on public.bills;
create policy "bills read" on public.bills
  for select using (auth.uid() = seller_id or auth.uid() = created_by);

do $$
begin
  alter publication supabase_realtime add table public.bills;
exception when duplicate_object then null;
end $$;

-- Confirmed v0.8: customer-facing counter screens

create table if not exists public.counters (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  name text not null,
  token_hash text unique,          -- sha256 of the device token; null until paired
  pair_code text unique,           -- one-time code shown to the owner
  pair_expires_at timestamptz,
  paired_at timestamptz,
  last_seen timestamptz,
  active boolean not null default true,
  current_sale_id uuid references public.sales(id) on delete set null,
  current_bill_id uuid references public.bills(id) on delete set null,
  current_set_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists counters_seller_idx on public.counters (seller_id);

alter table public.counters enable row level security;
drop policy if exists "counters owner read" on public.counters;
create policy "counters owner read" on public.counters
  for select using (auth.uid() = seller_id);

-- Confirmed v0.2: cashiers (staff), who-took-the-sale, owner push alerts

-- Staff: an owner adds a cashier by name + email. When that email signs in, the row is claimed.
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  role text not null default 'cashier' check (role in ('cashier')),
  active boolean not null default true,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  unique (seller_id, email)
);
create index if not exists staff_user_idx on public.staff (user_id);
create index if not exists staff_email_idx on public.staff (email);

-- Who created each sale
alter table public.sales add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.sales add column if not exists created_by_name text;
update public.sales set created_by = seller_id, created_by_name = coalesce(created_by_name, 'Owner') where created_by is null;
create index if not exists sales_created_by_idx on public.sales (created_by, created_at desc);

-- Web push subscriptions (owners' phones)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.staff enable row level security;
alter table public.push_subscriptions enable row level security; -- server-only, no policies

-- Owners see their whole business; cashiers see only sales they created.
drop policy if exists "sales read own" on public.sales;
drop policy if exists "sales read" on public.sales;
create policy "sales read" on public.sales
  for select using (auth.uid() = seller_id or auth.uid() = created_by);

drop policy if exists "staff owner read" on public.staff;
create policy "staff owner read" on public.staff
  for select using (auth.uid() = seller_id);

drop policy if exists "staff self read" on public.staff;
create policy "staff self read" on public.staff
  for select using (auth.uid() = user_id);

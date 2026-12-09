-- Confirmed v0.4: anti-fraud (shop codes, device tracking, owner alerts)

-- 1. Shop code: short public code shown on every sale screen and the counter sign
alter table public.sellers add column if not exists shop_code text;

do $$
declare r record; c text;
begin
  for r in select id from public.sellers where shop_code is null loop
    loop
      c := (floor(random() * 90000) + 10000)::int::text;
      exit when not exists (select 1 from public.sellers where shop_code = c);
    end loop;
    update public.sellers set shop_code = c where id = r.id;
  end loop;
end $$;

create unique index if not exists sellers_shop_code_key on public.sellers (shop_code);

-- 2. Which phone created each sale
alter table public.sales add column if not exists device_id text;

-- 3. Phones cashiers have used, per business
create table if not exists public.staff_devices (
  device_id text not null,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  staff_name text,
  user_id uuid references auth.users(id) on delete set null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  released_at timestamptz,
  primary key (device_id, seller_id)
);
create index if not exists staff_devices_device_idx on public.staff_devices (device_id);

-- 4. Alerts to an owner when one of their cashier phones collects for another business
create table if not exists public.device_alerts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  device_id text not null,
  staff_name text,
  reason text not null default 'other_business_sale' check (reason in ('other_business_sale', 'new_business_blocked')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (seller_id, device_id)
);

alter table public.staff_devices enable row level security; -- server only
alter table public.device_alerts enable row level security;

drop policy if exists "alerts owner read" on public.device_alerts;
create policy "alerts owner read" on public.device_alerts
  for select using (auth.uid() = seller_id);

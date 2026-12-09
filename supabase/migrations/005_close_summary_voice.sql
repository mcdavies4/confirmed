-- Confirmed v0.6: cash/POS entries, daily till close, evening email, voice language

alter table public.sellers add column if not exists voice_lang text not null default 'en';
alter table public.sellers drop constraint if exists sellers_voice_lang_check;
alter table public.sellers add constraint sellers_voice_lang_check check (voice_lang in ('en', 'pcm'));
alter table public.sellers add column if not exists email_summary boolean not null default true;

-- Cash and POS sales the cashier records by hand
create table if not exists public.till_entries (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text,
  kind text not null check (kind in ('cash', 'pos')),
  amount_kobo bigint not null check (amount_kobo >= 100),
  note text,
  items jsonb,
  created_at timestamptz not null default now()
);
create index if not exists till_entries_seller_idx on public.till_entries (seller_id, created_at desc);
create index if not exists till_entries_creator_idx on public.till_entries (created_by, created_at desc);

-- One close per person per business day
create table if not exists public.closes (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  staff_name text,
  business_date date not null,
  float_kobo bigint not null default 0,
  transfer_kobo bigint not null,
  transfer_count int not null default 0,
  cash_kobo bigint not null,
  pos_kobo bigint not null,
  expected_cash_kobo bigint not null,
  counted_cash_kobo bigint not null,
  difference_kobo bigint not null,
  note text,
  created_at timestamptz not null default now(),
  unique (seller_id, user_id, business_date)
);
create index if not exists closes_seller_date_idx on public.closes (seller_id, business_date desc);

alter table public.till_entries enable row level security;
alter table public.closes enable row level security;

drop policy if exists "till read" on public.till_entries;
create policy "till read" on public.till_entries
  for select using (auth.uid() = seller_id or auth.uid() = created_by);

drop policy if exists "closes read" on public.closes;
create policy "closes read" on public.closes
  for select using (auth.uid() = seller_id or auth.uid() = user_id);

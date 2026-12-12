-- v1.1: monthly plan, nightly payouts (already applied to production on 2026-12-12)
alter table public.sellers add column if not exists plan_until timestamptz;
alter table public.sellers add column if not exists payout_mode text not null default 'nightly';
alter table public.sellers drop constraint if exists sellers_payout_mode_check;
alter table public.sellers add constraint sellers_payout_mode_check check (payout_mode in ('nightly', 'manual'));
create table if not exists public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  reference text not null unique,
  checkout_id text unique,
  amount_kobo bigint not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.plan_payments enable row level security;
drop policy if exists plan_payments_owner_read on public.plan_payments;
create policy plan_payments_owner_read on public.plan_payments for select using (seller_id = auth.uid());

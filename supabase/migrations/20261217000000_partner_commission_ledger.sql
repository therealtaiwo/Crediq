-- CrediQ partner commission ledger and monthly payout lifecycle.
-- All writes are performed by the founder-only server API using the Supabase service role.

create table if not exists public.partner_commissions (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.referrals(id) on delete restrict,
  payment_id uuid not null references public.payments(id) on delete restrict,
  learner_id uuid not null,
  payment_amount_ngn numeric(12,2) not null check (payment_amount_ngn > 0),
  commission_rate numeric(5,2) not null check (commission_rate >= 0 and commission_rate <= 50),
  commission_amount_ngn numeric(12,2) not null check (commission_amount_ngn >= 0),
  first_verified_payment_at timestamptz not null,
  payment_verified_at timestamptz not null,
  eligibility_ends_at timestamptz not null,
  payout_month date not null,
  status text not null default 'pending' check (status in ('pending','paid','voided')),
  payout_id uuid,
  created_at timestamptz not null default now(),
  unique (payment_id)
);

create index if not exists partner_commissions_referral_status_month_idx
  on public.partner_commissions (referral_id, status, payout_month);

alter table public.partner_commissions enable row level security;

-- Existing payout history is retained. New records begin pending and are only
-- marked paid after the founder records the actual transfer.
alter table public.partner_payouts
  drop constraint if exists partner_payouts_status_check;
alter table public.partner_payouts
  add constraint partner_payouts_status_check
  check (status in ('pending','paid','voided'));
alter table public.partner_payouts
  alter column paid_at drop not null,
  alter column paid_at drop default;
alter table public.partner_payouts alter column status set default 'pending';

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partner_commissions_payout_id_fkey'
      and conrelid = 'public.partner_commissions'::regclass
  ) then
    alter table public.partner_commissions
      add constraint partner_commissions_payout_id_fkey
      foreign key (payout_id) references public.partner_payouts(id) on delete restrict;
  end if;
end $migration$;

create index if not exists partner_commissions_payout_id_idx
  on public.partner_commissions (payout_id);

-- Atomically mark a payout and all of its commission rows as paid.
create or replace function public.mark_partner_payout_paid(
  p_payout_id uuid,
  p_payment_reference text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if nullif(trim(p_payment_reference), '') is null then
    raise exception 'Payment reference is required';
  end if;

  update public.partner_payouts
     set status = 'paid',
         paid_at = now(),
         payment_reference = left(trim(p_payment_reference), 120)
   where id = p_payout_id
     and status = 'pending';

  if not found then
    raise exception 'Payout is not pending or was already processed';
  end if;

  update public.partner_commissions
     set status = 'paid'
   where payout_id = p_payout_id
     and status = 'pending';

  return true;
end;
$$;

revoke all on function public.mark_partner_payout_paid(uuid, text) from public;
revoke all on function public.mark_partner_payout_paid(uuid, text) from anon, authenticated;
grant execute on function public.mark_partner_payout_paid(uuid, text) to service_role;

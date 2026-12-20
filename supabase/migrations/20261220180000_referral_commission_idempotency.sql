-- Make partner commission crediting idempotent per verified Paystack payment.
-- One payment can create at most one commission event, regardless of webhook retries
-- or manual reference verification.

create table if not exists public.referral_commission_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  referral_id uuid not null references public.referrals(id) on delete restrict,
  learner_id uuid not null references public.learner_profiles(id) on delete restrict,
  commission_amount numeric not null check (commission_amount >= 0),
  created_at timestamptz not null default now(),
  constraint referral_commission_events_payment_id_key unique (payment_id)
);

create index if not exists referral_commission_events_referral_idx
  on public.referral_commission_events (referral_id, created_at desc);

alter table public.referral_commission_events enable row level security;
revoke all on table public.referral_commission_events from public, anon, authenticated;
grant all on table public.referral_commission_events to service_role;

create or replace function public.credit_referral_conversion_for_payment_v2(
  p_provider_transaction_id text,
  p_commission numeric default 500
)
returns table(credited boolean, commission_event_id uuid)
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_payment public.payments%rowtype;
  v_referral_id uuid;
  v_event_id uuid;
  v_commission numeric := greatest(coalesce(p_commission, 500), 0);
begin
  if p_provider_transaction_id is null
     or btrim(p_provider_transaction_id) = '' then
    raise exception 'provider transaction reference is required';
  end if;

  -- Serialize concurrent webhook/manual-verification attempts for this payment.
  select *
    into v_payment
  from public.payments
  where provider = 'paystack'
    and provider_transaction_id = btrim(p_provider_transaction_id)
  for update;

  if not found or v_payment.status <> 'verified' then
    return query select false, null::uuid;
    return;
  end if;

  -- Only a payment that actually granted Premium can earn a partner commission.
  if not exists (
    select 1
    from public.entitlements e
    where e.payment_id = v_payment.id
      and e.entitlement_type = 'premium'
  ) then
    return query select false, null::uuid;
    return;
  end if;

  -- Prefer the immutable attribution record; retain compatibility with older
  -- learner profiles that only have referred_by populated.
  select ra.referral_id
    into v_referral_id
  from public.referral_attributions ra
  where ra.referred_learner_id = v_payment.learner_id
  limit 1;

  if v_referral_id is null then
    select r.id
      into v_referral_id
    from public.learner_profiles lp
    join public.referrals r
      on upper(btrim(r.referral_code)) = upper(btrim(lp.referred_by))
    where lp.id = v_payment.learner_id
    limit 1;
  end if;

  if v_referral_id is null then
    return query select false, null::uuid;
    return;
  end if;

  -- The unique payment_id constraint is the final idempotency guard.
  insert into public.referral_commission_events (
    payment_id, referral_id, learner_id, commission_amount
  )
  values (
    v_payment.id, v_referral_id, v_payment.learner_id, v_commission
  )
  on conflict (payment_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return query select false, null::uuid;
    return;
  end if;

  update public.referrals
  set conversions = conversions + 1,
      earnings = earnings + v_commission,
      updated_at = now()
  where id = v_referral_id;

  return query select true, v_event_id;
end;
$function$;

revoke all on function public.credit_referral_conversion_for_payment_v2(text, numeric) from public;
revoke all on function public.credit_referral_conversion_for_payment_v2(text, numeric) from anon, authenticated;
grant execute on function public.credit_referral_conversion_for_payment_v2(text, numeric) to service_role;

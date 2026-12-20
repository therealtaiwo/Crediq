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

insert into public.referral_attributions (
  referral_id, referred_learner_id, attributed_at, provenance
)
select
  r.id,
  lp.id,
  coalesce(lp.created_at, now()),
  jsonb_build_object(
    'source', 'legacy_referred_by_backfill',
    'referral_code', upper(btrim(lp.referred_by))
  )
from public.learner_profiles lp
join public.referrals r
  on upper(btrim(r.referral_code)) = upper(btrim(lp.referred_by))
where lp.referred_by is not null
  and btrim(lp.referred_by) <> ''
  and r.referrer_learner_id <> lp.id
on conflict (referred_learner_id) do nothing;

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
  v_referrer_id uuid;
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
    select owner.id
      into v_referrer_id
    from public.learner_profiles learner
    join public.learner_profiles owner
      on upper(btrim(owner.referral_code)) = upper(btrim(learner.referred_by))
    where learner.id = v_payment.learner_id
      and owner.id <> learner.id
    limit 1;

    if v_referrer_id is not null then
      -- Older student referral codes existed only on learner_profiles.
      -- Materialize the legacy owner as a student-ambassador referral record.
      insert into public.referrals (
        referral_code, referrer_learner_id, partner_name,
        partner_type, partner_email, commission_rate, is_active
      )
      select
        upper(btrim(owner.referral_code)),
        owner.id,
        coalesce(nullif(btrim(owner.display_name), ''), upper(btrim(owner.referral_code))),
        'student_ambassador',
        null,
        20,
        true
      from public.learner_profiles owner
      where owner.id = v_referrer_id
      on conflict (referral_code) do nothing;

      select r.id
        into v_referral_id
      from public.referrals r
      join public.learner_profiles owner
        on owner.id = v_referrer_id
       and upper(btrim(r.referral_code)) = upper(btrim(owner.referral_code))
      limit 1;
    end if;
  end if;

  if v_referral_id is null then
    return query select false, null::uuid;
    return;
  end if;

  if exists (
    select 1 from public.referrals r
    where r.id = v_referral_id and coalesce(r.is_active, true) = false
  ) then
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


-- Backfill existing learner-to-learner referral codes where the owner is
-- verifiable from learner_profiles. Unresolvable historical codes are left
-- untouched rather than assigned to a guessed partner.
with legacy_codes as (
  select distinct upper(btrim(referred_by)) as code
  from public.learner_profiles
  where referred_by is not null and btrim(referred_by) <> ''
)
insert into public.referrals (
  referral_code, referrer_learner_id, partner_name, partner_type,
  partner_email, commission_rate, is_active
)
select
  upper(btrim(owner.referral_code)),
  owner.id,
  coalesce(nullif(btrim(owner.display_name), ''), upper(btrim(owner.referral_code))),
  'student_ambassador',
  null,
  20,
  true
from public.learner_profiles owner
join legacy_codes lc on upper(btrim(owner.referral_code)) = lc.code
where exists (
  select 1 from public.learner_profiles referred
  where upper(btrim(referred.referred_by)) = lc.code and referred.id <> owner.id
)
and not exists (
  select 1 from public.referrals existing
  where upper(btrim(existing.referral_code)) = lc.code
)
on conflict (referral_code) do nothing;

insert into public.referral_attributions (
  referral_id, referred_learner_id, attributed_at, provenance
)
select
  r.id,
  referred.id,
  coalesce(referred.created_at, now()),
  jsonb_build_object(
    'source', 'legacy_referred_by_backfill',
    'referral_code', upper(btrim(referred.referred_by))
  )
from public.learner_profiles referred
join public.referrals r
  on upper(btrim(r.referral_code)) = upper(btrim(referred.referred_by))
where referred.referred_by is not null
  and btrim(referred.referred_by) <> ''
  and r.referrer_learner_id <> referred.id
on conflict (referred_learner_id) do nothing;

update public.referrals r
set signups = (
  select count(*)::integer
  from public.referral_attributions ra
  where ra.referral_id = r.id
),
updated_at = now()
where exists (
  select 1 from public.referral_attributions ra where ra.referral_id = r.id
);

-- Retire the legacy learner-id-only credit RPC: it has no payment idempotency key.
revoke all on function public.credit_referral_conversion_v1(uuid, numeric) from public;
revoke all on function public.credit_referral_conversion_v1(uuid, numeric) from anon, authenticated;
grant execute on function public.credit_referral_conversion_v1(uuid, numeric) to service_role;

revoke all on function public.credit_referral_conversion_for_payment_v2(text, numeric) from public;
revoke all on function public.credit_referral_conversion_for_payment_v2(text, numeric) from anon, authenticated;
grant execute on function public.credit_referral_conversion_for_payment_v2(text, numeric) to service_role;

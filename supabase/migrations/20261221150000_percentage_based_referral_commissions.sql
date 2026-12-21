-- Calculate each commission from the referral's agreed percentage and the
-- verified Premium payment amount. The ledger remains the source of truth.
-- Keep the two-argument signature so existing webhook/verification callers
-- remain compatible; p_commission is intentionally no longer authoritative.

-- Reconcile existing non-refunded commission events that were previously
-- written as a flat ₦500 against the percentage agreed for each partner.
update public.referral_commission_events e
set commission_amount = round((p.amount * greatest(0, least(100, coalesce(r.commission_rate, 20)))) / 100, 2)
from public.payments p, public.referrals r
where e.payment_id = p.id
  and e.referral_id = r.id
  and e.reversed_at is null
  and p.status = 'verified';

-- Rebuild cached referral earnings from the ledger after the correction.
update public.referrals r
set earnings = coalesce((
  select sum(e.commission_amount)
  from public.referral_commission_events e
  where e.referral_id = r.id
    and e.reversed_at is null
), 0),
updated_at = now();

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
  v_rate numeric;
  v_commission numeric;
begin
  if p_provider_transaction_id is null
     or btrim(p_provider_transaction_id) = '' then
    raise exception 'provider transaction reference is required';
  end if;

  -- Serialize concurrent webhook/manual-verification attempts for this payment.
  select * into v_payment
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
    select 1 from public.entitlements e
    where e.payment_id = v_payment.id
      and e.entitlement_type = 'premium'
  ) then
    return query select false, null::uuid;
    return;
  end if;

  -- Prefer immutable attribution; retain legacy referred_by compatibility.
  select ra.referral_id into v_referral_id
  from public.referral_attributions ra
  where ra.referred_learner_id = v_payment.learner_id
  limit 1;

  if v_referral_id is null then
    select owner.id into v_referrer_id
    from public.learner_profiles learner
    join public.learner_profiles owner
      on upper(btrim(owner.referral_code)) = upper(btrim(learner.referred_by))
    where learner.id = v_payment.learner_id
      and owner.id <> learner.id
    limit 1;

    if v_referrer_id is not null then
      insert into public.referrals (
        referral_code, referrer_learner_id, partner_name,
        partner_type, partner_email, commission_rate, is_active
      )
      select
        upper(btrim(owner.referral_code)), owner.id,
        coalesce(nullif(btrim(owner.display_name), ''), upper(btrim(owner.referral_code))),
        'student_ambassador', null, 20, true
      from public.learner_profiles owner
      where owner.id = v_referrer_id
      on conflict (referral_code) do nothing;

      select r.id into v_referral_id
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

  select
    case
      when coalesce(r.is_active, true) = false then null
      else greatest(0, least(100, coalesce(r.commission_rate, 20)))
    end
  into v_rate
  from public.referrals r
  where r.id = v_referral_id;

  if v_rate is null then
    return query select false, null::uuid;
    return;
  end if;

  -- Percentage is applied to the verified payment amount, rounded to kobo.
  v_commission := round((v_payment.amount * v_rate) / 100, 2);

  insert into public.referral_commission_events (
    payment_id, referral_id, learner_id, commission_amount
  )
  values (v_payment.id, v_referral_id, v_payment.learner_id, v_commission)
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

revoke all on function public.credit_referral_conversion_for_payment_v2(text, numeric) from public, anon, authenticated;
grant execute on function public.credit_referral_conversion_for_payment_v2(text, numeric) to service_role;

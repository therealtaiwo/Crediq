-- Process a full Paystack refund atomically with payment, entitlement and
-- partner commission reversal. Partial refunds are surfaced for manual review.
alter table public.referral_commission_events
  add column if not exists reversed_at timestamptz;

create or replace function public.process_paystack_refund(
  p_provider_transaction_id text,
  p_refund_amount numeric
)
returns table(
  payment_id uuid,
  payment_status public.payment_status,
  revoked_entitlements integer,
  reversed_commissions integer,
  outcome text
)
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_payment public.payments%rowtype;
  v_refund_amount numeric := greatest(coalesce(p_refund_amount, 0), 0);
  v_revoked integer := 0;
  v_reversed integer := 0;
begin
  if p_provider_transaction_id is null or btrim(p_provider_transaction_id) = '' then
    raise exception 'Paystack transaction reference is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('paystack-refund:' || btrim(p_provider_transaction_id), 0)
  );

  select p.* into v_payment
  from public.payments p
  where p.provider = 'paystack'
    and p.provider_transaction_id = btrim(p_provider_transaction_id)
  for update;

  if not found then
    raise exception 'Payment reference not found; retry refund processing';
  end if;

  if v_refund_amount < v_payment.amount then
    return query select v_payment.id, v_payment.status, 0, 0, 'partial_refund_review_required'::text;
    return;
  end if;

  if v_payment.status <> 'refunded' then
    update public.payments p
    set status = 'refunded', updated_at = now()
    where p.id = v_payment.id
    returning p.* into v_payment;
  end if;

  update public.entitlements e
  set status = 'revoked'
  where e.payment_id = v_payment.id
    and e.entitlement_type = 'premium'
    and e.status = 'active';
  get diagnostics v_revoked = row_count;

  -- Reverse each partner commission once, in the same transaction as refunding
  -- the payment. The reversal marker makes repeated Paystack events harmless.
  with reversed as (
    update public.referral_commission_events rce
    set reversed_at = coalesce(rce.reversed_at, now())
    where rce.payment_id = v_payment.id
      and rce.reversed_at is null
    returning rce.referral_id, rce.commission_amount
  ), totals as (
    select referral_id, sum(commission_amount) as amount, count(*)::integer as events
    from reversed
    group by referral_id
  ), adjusted as (
    update public.referrals r
    set earnings = greatest(coalesce(r.earnings, 0) - totals.amount, 0),
        conversions = greatest(coalesce(r.conversions, 0) - totals.events, 0),
        updated_at = now()
    from totals
    where r.id = totals.referral_id
    returning totals.events
  )
  select coalesce(sum(events), 0)::integer into v_reversed from adjusted;

  return query select v_payment.id, v_payment.status, v_revoked, v_reversed, 'refunded'::text;
end;
$function$;

revoke all on function public.process_paystack_refund(text, numeric) from public, anon, authenticated;
grant execute on function public.process_paystack_refund(text, numeric) to service_role;

-- Serialize all entitlement grants for the same provider transaction.
-- The payments unique constraint prevents duplicate payment rows, but a plain
-- SELECT ... FOR UPDATE cannot lock a row that does not exist yet. Two first-time
-- deliveries could otherwise race and both attempt to create the entitlement.
create or replace function public.record_verified_payment_and_grant_entitlement(
  p_learner_id uuid,
  p_provider text,
  p_provider_transaction_id text,
  p_amount numeric,
  p_currency text,
  p_provider_payload jsonb default '{}'::jsonb,
  p_verified_at timestamptz default now(),
  p_entitlement_type text default 'premium',
  p_starts_at timestamptz default now(),
  p_expires_at timestamptz default null,
  p_source_reference text default null
)
returns table(payment_id uuid, entitlement_id uuid, payment_status public.payment_status, entitlement_status public.entitlement_status)
language plpgsql security definer set search_path = public
as $function$
declare
  v_payment public.payments%rowtype;
  v_entitlement public.entitlements%rowtype;
begin
  if p_learner_id is null then raise exception 'learner_id is required'; end if;
  if p_provider is null or btrim(p_provider) = '' then raise exception 'provider is required'; end if;
  if p_provider_transaction_id is null or btrim(p_provider_transaction_id) = '' then raise exception 'provider transaction/reference is required'; end if;
  if p_entitlement_type is null or btrim(p_entitlement_type) = '' then raise exception 'entitlement_type is required'; end if;
  if p_expires_at is not null and p_expires_at < p_starts_at then raise exception 'entitlement expiry cannot precede start'; end if;
  if not exists (select 1 from public.learner_profiles lp where lp.id = p_learner_id) then
    raise exception 'learner does not exist: %', p_learner_id;
  end if;

  -- Transaction-scoped lock also covers the "payment row does not exist yet"
  -- case. The unique payments(provider, provider_transaction_id) constraint
  -- remains the final database-level duplicate guard.
  perform pg_advisory_xact_lock(
    hashtextextended(p_provider || ':' || btrim(p_provider_transaction_id), 0)
  );

  select p.* into v_payment from public.payments p
  where p.provider = p_provider and p.provider_transaction_id = btrim(p_provider_transaction_id)
  for update;

  if found then
    if v_payment.learner_id <> p_learner_id then raise exception 'payment transaction is already bound to a different learner'; end if;
    if v_payment.amount is distinct from p_amount or v_payment.currency is distinct from p_currency then
      raise exception 'payment transaction conflicts with previously recorded amount/currency';
    end if;
    if v_payment.status in ('failed','refunded','cancelled') then
      raise exception 'payment transaction is in terminal non-verifiable state: %', v_payment.status;
    end if;
    update public.payments p set status='verified',
      provider_payload=coalesce(p_provider_payload,p.provider_payload),
      verified_at=coalesce(v_payment.verified_at,p_verified_at), updated_at=now()
    where p.id=v_payment.id returning p.* into v_payment;
  else
    insert into public.payments(learner_id,provider,provider_transaction_id,amount,currency,status,provider_payload,verified_at)
    values(p_learner_id,p_provider,btrim(p_provider_transaction_id),p_amount,p_currency,'verified',coalesce(p_provider_payload,'{}'::jsonb),p_verified_at)
    returning * into v_payment;
  end if;

  select e.* into v_entitlement from public.entitlements e
  where e.payment_id=v_payment.id and e.entitlement_type=p_entitlement_type
  for update;

  if not found then
    insert into public.entitlements(learner_id,entitlement_type,status,source,payment_id,starts_at,expires_at,source_reference,provenance)
    values(p_learner_id,p_entitlement_type,'active','payment',v_payment.id,p_starts_at,p_expires_at,p_source_reference,
      jsonb_build_object('authority','server','payment_id',v_payment.id,'provider',p_provider,'provider_transaction_id',btrim(p_provider_transaction_id)))
    returning * into v_entitlement;
  else
    if v_entitlement.learner_id <> p_learner_id then
      raise exception 'existing entitlement belongs to a different learner';
    end if;
  end if;
  return query select v_payment.id,v_entitlement.id,v_payment.status,v_entitlement.status;
end;
$function$;

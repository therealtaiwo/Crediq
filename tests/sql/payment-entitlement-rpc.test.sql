-- Disposable PostgreSQL integration test for the payment entitlement RPC.
-- This schema is intentionally minimal and exists only inside GitHub Actions.
\set ON_ERROR_STOP on

-- Supabase roles referenced by production migrations; create only in this
-- disposable CI database so privilege statements can be validated safely.
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end;
$roles$;

create type public.payment_status as enum ('pending','verified','failed','refunded','cancelled');
create type public.entitlement_status as enum ('active','expired','revoked');

create table public.learner_profiles (
  id uuid primary key
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learner_profiles(id),
  provider text not null,
  provider_transaction_id text not null,
  amount numeric not null,
  currency text not null,
  status public.payment_status not null default 'pending',
  provider_payload jsonb not null default '{}'::jsonb,
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(provider, provider_transaction_id)
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  earnings numeric not null default 0,
  conversions integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.referral_commission_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  referral_id uuid not null references public.referrals(id) on delete restrict,
  learner_id uuid not null references public.learner_profiles(id) on delete restrict,
  commission_amount numeric not null check (commission_amount >= 0),
  created_at timestamptz not null default now(),
  constraint referral_commission_events_payment_id_key unique (payment_id)
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learner_profiles(id),
  entitlement_type text not null,
  status public.entitlement_status not null,
  source text not null,
  payment_id uuid not null references public.payments(id),
  starts_at timestamptz not null,
  expires_at timestamptz,
  source_reference text,
  provenance jsonb not null default '{}'::jsonb,
  unique(payment_id, entitlement_type)
);

\ir ../../supabase/migrations/20261220193000_fix_payment_entitlement_rpc_ambiguity.sql
\ir ../../supabase/migrations/20261220220000_serialize_payment_entitlement_grants.sql
\ir ../../supabase/migrations/20261221120000_atomic_paystack_refund_processing.sql

insert into public.learner_profiles(id)
values ('11111111-1111-4111-8111-111111111111');

do $test$
declare
  first_result record;
  second_result record;
  payment_count integer;
  entitlement_count integer;
  function_source text;
begin
  select * into first_result
  from public.record_verified_payment_and_grant_entitlement(
    '11111111-1111-4111-8111-111111111111',
    'paystack',
    'ci-idempotency-reference',
    790,
    'NGN',
    '{"source":"ci-test"}'::jsonb
  );

  select * into second_result
  from public.record_verified_payment_and_grant_entitlement(
    '11111111-1111-4111-8111-111111111111',
    'paystack',
    'ci-idempotency-reference',
    790,
    'NGN',
    '{"source":"ci-retry"}'::jsonb
  );

  if first_result.payment_id is distinct from second_result.payment_id then
    raise exception 'Retry created a second payment row';
  end if;
  if first_result.entitlement_id is distinct from second_result.entitlement_id then
    raise exception 'Retry created a second entitlement';
  end if;

  select count(*) into payment_count from public.payments
  where provider='paystack' and provider_transaction_id='ci-idempotency-reference';
  select count(*) into entitlement_count from public.entitlements
  where payment_id=first_result.payment_id and entitlement_type='premium';

  if payment_count <> 1 or entitlement_count <> 1 then
    raise exception 'Expected exactly one payment and entitlement; got %, %', payment_count, entitlement_count;
  end if;

  select pg_get_functiondef('public.record_verified_payment_and_grant_entitlement(uuid,text,text,numeric,text,jsonb,timestamp with time zone,text,timestamp with time zone,timestamp with time zone,text)'::regprocedure)
  into function_source;
  if position('pg_advisory_xact_lock' in function_source) = 0 then
    raise exception 'RPC is missing transaction-scoped advisory lock';
  end if;


  -- Full refund is atomic and repeat-safe: revoke only the refunded purchase
  -- and reverse its partner commission exactly once.
  insert into public.referrals(id, earnings, conversions)
  values ('22222222-2222-4222-8222-222222222222', 500, 1);
  insert into public.referral_commission_events(payment_id, referral_id, learner_id, commission_amount)
  values (first_result.payment_id, '22222222-2222-4222-8222-222222222222',
          '11111111-1111-4111-8111-111111111111', 500);

  perform * from public.process_paystack_refund('ci-idempotency-reference', 790);
  perform * from public.process_paystack_refund('ci-idempotency-reference', 790);

  if (select status from public.payments where id = first_result.payment_id) <> 'refunded' then
    raise exception 'Full refund did not mark payment refunded';
  end if;
  if (select status from public.entitlements where id = first_result.entitlement_id) <> 'revoked' then
    raise exception 'Full refund did not revoke the entitlement funded by this payment';
  end if;
  if (select earnings from public.referrals where id = '22222222-2222-4222-8222-222222222222') <> 0
     or (select conversions from public.referrals where id = '22222222-2222-4222-8222-222222222222') <> 0 then
    raise exception 'Partner commission totals were not reversed exactly once';
  end if;
  if (select count(*) from public.referral_commission_events
      where payment_id = first_result.payment_id and reversed_at is not null) <> 1 then
    raise exception 'Commission reversal marker missing or duplicated';
  end if;

  -- Partial refunds are deliberately not treated as full reversals.
  select * into first_result
  from public.record_verified_payment_and_grant_entitlement(
    '11111111-1111-4111-8111-111111111111',
    'paystack',
    'ci-partial-refund-reference',
    790,
    'NGN',
    '{"source":"ci-partial-test"}'::jsonb
  );
  if (select outcome from public.process_paystack_refund('ci-partial-refund-reference', 300)) <> 'partial_refund_review_required' then
    raise exception 'Partial refund was not flagged for manual review';
  end if;
  if (select status from public.entitlements where payment_id = first_result.payment_id and entitlement_type='premium') <> 'active' then
    raise exception 'Partial refund incorrectly revoked Premium';
  end if;

  raise notice 'PASS: payment idempotency, advisory lock, atomic full refund, commission reversal, duplicate refund and partial refund protections';
end;
$test$;

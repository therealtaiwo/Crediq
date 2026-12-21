-- Disposable PostgreSQL integration test for the payment entitlement RPC.
-- This schema is intentionally minimal and exists only inside GitHub Actions.
\set ON_ERROR_STOP on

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

  raise notice 'PASS: migrations apply; retry is idempotent; advisory lock is installed';
end;
$test$;

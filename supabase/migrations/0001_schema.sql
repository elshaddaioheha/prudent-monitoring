-- Prudent Monitoring: tables, constraints and audit trail.
-- Totals (exposure, shortfall, margin) are never stored; see 0003_calculations.sql.

create schema if not exists private;

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('investor', 'investee')),
  name text not null unique check (length(trim(name)) between 2 and 120),
  sector text,
  registration_no text,
  contact_name text,
  contact_email text,
  address text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('prudent', 'investor', 'investee')),
  organisation_id uuid references public.organisations (id),
  -- Prudent staff belong to no client organisation; everyone else must.
  check ((role = 'prudent') = (organisation_id is null))
);

create table public.commodities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  title text not null check (length(trim(title)) between 3 and 160),
  -- The investee owns the underlying record.
  investee_id uuid not null references public.organisations (id),
  commodity_id uuid not null references public.commodities (id),
  activity text not null,
  status text not null default 'active' check (status in ('active', 'completed')),
  start_date date not null,
  end_date date not null,
  expected_volume numeric(14, 3) not null check (expected_volume > 0),
  procurement_price numeric(16, 2) not null check (procurement_price > 0),   -- NGN per tonne
  projected_sale_price numeric(16, 2) not null check (projected_sale_price > 0), -- NGN per tonne
  deviation_threshold_pct numeric(5, 2) not null default 10 check (deviation_threshold_pct between 0 and 100),
  price_threshold_pct numeric(5, 2) not null default 10 check (price_threshold_pct between 0 and 100),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on public.transactions (investee_id);

-- An investment is both the money deployed and the contractual basis for access.
create table public.investments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id),
  investor_id uuid not null references public.organisations (id),
  capital_deployed numeric(18, 2) not null check (capital_deployed > 0),
  agreement_ref text not null,
  obligations_end date not null,
  access_ended_at timestamptz,
  access_ended_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (transaction_id, investor_id)
);
create index on public.investments (investor_id);

create table public.repayment_schedule (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments (id),
  due_date date not null,
  amount numeric(18, 2) not null check (amount > 0)
);
create index on public.repayment_schedule (investment_id);

create table public.repayments (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments (id),
  amount numeric(18, 2) not null check (amount > 0),
  paid_on date not null,
  payment_ref text not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (investment_id, payment_ref)
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id),
  title text not null check (length(trim(title)) between 2 and 160),
  due_date date not null,
  created_at timestamptz not null default now()
);
create index on public.milestones (transaction_id);

create table public.monitoring_reports (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id),
  version int not null default 1,
  amends_id uuid unique references public.monitoring_reports (id),
  amendment_reason text,
  superseded_by uuid references public.monitoring_reports (id),
  title text not null check (length(trim(title)) between 3 and 160),
  monitoring_date date not null,
  findings text not null check (length(trim(findings)) >= 10),
  observations text,
  verified_volume numeric(14, 3) check (verified_volume >= 0), -- cumulative tonnes to date
  status text not null default 'draft' check (status in ('draft', 'verified', 'published')),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  check (amends_id is null or length(trim(amendment_reason)) >= 5),
  check (status = 'draft' or verified_at is not null),
  check (status <> 'published' or published_at is not null)
);
create index on public.monitoring_reports (transaction_id);

create table public.report_milestones (
  report_id uuid not null references public.monitoring_reports (id) on delete cascade,
  milestone_id uuid not null references public.milestones (id),
  primary key (report_id, milestone_id)
);

create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.monitoring_reports (id) on delete cascade,
  kind text not null check (kind in ('document', 'photograph', 'inspection_report')),
  file_name text not null,
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  uploaded_by uuid references public.profiles (id) default auth.uid(),
  uploaded_at timestamptz not null default now()
);
create index on public.evidence (report_id);
create index on public.evidence (storage_path);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id),
  investment_id uuid references public.investments (id), -- set when the alert concerns one investor only
  report_id uuid references public.monitoring_reports (id),
  rule text not null check (rule in ('procurement_shortfall', 'milestone_overdue', 'repayment_overdue', 'price_adverse', 'manual')),
  severity text not null check (severity in ('medium', 'high')),
  title text not null,
  detail text not null,
  metric_value numeric,
  threshold_value numeric,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index on public.alerts (transaction_id);
-- One open alert per automatic rule, so repeated evaluation cannot duplicate.
create unique index alerts_one_open_per_rule on public.alerts
  (transaction_id, rule, coalesce(investment_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'open' and rule <> 'manual';

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id),
  alert_id uuid references public.alerts (id),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) >= 5),
  action_owner text not null check (action_owner in ('investee', 'investor', 'prudent')),
  due_date date,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.recommendations (transaction_id);

create table public.price_quotes (
  id uuid primary key default gen_random_uuid(),
  commodity_id uuid not null references public.commodities (id),
  source text not null,
  source_url text not null,
  instrument text not null,
  price numeric(18, 4) not null check (price > 0),
  currency text not null,
  unit text not null,
  fx_rate numeric(18, 6) not null check (fx_rate > 0),
  price_ngn_tonne numeric(18, 2) not null check (price_ngn_tonne > 0),
  as_of timestamptz not null,
  fetched_at timestamptz not null default now(),
  max_age_days int not null, -- older than this and the quote is shown as stale
  priority int not null default 1, -- 1 = preferred source
  is_proxy boolean not null default false,
  simulated boolean not null default false,
  unique (commodity_id, source, as_of)
);
create index on public.price_quotes (commodity_id, as_of desc);

create table public.price_source_status (
  source text primary key,
  last_attempt_at timestamptz not null,
  last_success_at timestamptz,
  last_error text
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  transaction_id uuid,
  entity text not null,
  entity_id uuid,
  action text not null,
  actor_id uuid,
  actor_name text not null,
  changes jsonb not null,
  at timestamptz not null default now()
);
create index on public.audit_events (transaction_id, at desc);

-- ---------------------------------------------------------------- audit
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  r jsonb := coalesce(n, o);
  tid uuid;
  diff jsonb;
begin
  tid := case
    when tg_table_name = 'transactions' then (r ->> 'id')::uuid
    when r ? 'transaction_id' then (r ->> 'transaction_id')::uuid
    when r ? 'investment_id' then (select i.transaction_id from public.investments i where i.id = (r ->> 'investment_id')::uuid)
    when r ? 'report_id' then (select m.transaction_id from public.monitoring_reports m where m.id = (r ->> 'report_id')::uuid)
  end;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k.key, jsonb_build_object('from', o -> k.key, 'to', k.value)) into diff
      from jsonb_each(n) k where k.value is distinct from o -> k.key;
    if diff is null then return null; end if;
  else
    diff := r;
  end if;
  insert into public.audit_events (transaction_id, entity, entity_id, action, actor_id, actor_name, changes)
  values (tid, tg_table_name, (r ->> 'id')::uuid, lower(tg_op), auth.uid(),
          coalesce((select p.full_name from public.profiles p where p.id = auth.uid()), 'System'), diff);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organisations', 'transactions', 'investments', 'repayments', 'milestones',
    'monitoring_reports', 'evidence', 'alerts', 'recommendations'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
      for each row execute function private.audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- integrity
-- A published report never changes; only the pointer to its replacement may be set.
create function private.lock_published_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'published' and (tg_op = 'DELETE'
     or (to_jsonb(new) - 'superseded_by') is distinct from (to_jsonb(old) - 'superseded_by')) then
    raise exception 'Published reports are locked. Create an amendment instead.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger lock_published before update or delete on public.monitoring_reports
  for each row execute function private.lock_published_report();

-- Evidence and milestone claims are fixed once their report leaves draft.
create function private.lock_report_children() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid := case when tg_op = 'DELETE' then old.report_id else new.report_id end;
begin
  if (select r.status from public.monitoring_reports r where r.id = rid) <> 'draft' then
    raise exception 'Return this report to draft before changing its contents.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger lock_evidence before insert or update or delete on public.evidence
  for each row execute function private.lock_report_children();
create trigger lock_report_milestones before insert or update or delete on public.report_milestones
  for each row execute function private.lock_report_children();

-- Organisations must play the role they are referenced in.
create function private.check_org_kind() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  want text := tg_argv[0];
  org uuid := (to_jsonb(new) ->> tg_argv[1])::uuid;
begin
  if not exists (select 1 from public.organisations o where o.id = org and o.kind = want) then
    raise exception 'The selected organisation is not an %.', want;
  end if;
  return new;
end $$;
create trigger investee_kind before insert or update of investee_id on public.transactions
  for each row execute function private.check_org_kind('investee', 'investee_id');
create trigger investor_kind before insert or update of investor_id on public.investments
  for each row execute function private.check_org_kind('investor', 'investor_id');

-- 1. Optional cumulative volume targets by date, so an early count is judged against what was due by then.
-- 2. Adding a milestone now runs the risk rules at once.

create table public.volume_targets (
  transaction_id uuid not null references public.transactions (id),
  due_date date not null,
  volume numeric(14, 3) not null check (volume > 0), -- cumulative tonnes
  primary key (transaction_id, due_date)
);
alter table public.volume_targets enable row level security;
revoke all on public.volume_targets from anon, authenticated;
grant select on public.volume_targets to authenticated;
grant all on public.volume_targets to service_role;
create policy read on public.volume_targets for select to authenticated using (private.can_view_transaction(transaction_id));
create trigger audit after insert or update or delete on public.volume_targets for each row execute function private.audit();

create or replace view public.transaction_performance with (security_invoker = true) as
select t.id as transaction_id,
  t.expected_volume,
  v.verified_volume,
  v.monitoring_date as verified_on,
  round((pl.volume - v.verified_volume) / pl.volume * 100, 2) as shortfall_pct,
  ms.total as milestones_total, ms.completed as milestones_completed, ms.overdue as milestones_overdue,
  f.capital_deployed, f.repaid, f.outstanding, f.overdue as repayment_overdue,
  a.open_alerts, a.high_alerts,
  -- Margins use verified volume once there is one, otherwise the plan.
  coalesce(v.verified_volume, t.expected_volume) as margin_volume,
  (t.projected_sale_price - t.procurement_price) * coalesce(v.verified_volume, t.expected_volume) as projected_margin,
  round((t.projected_sale_price - t.procurement_price) / t.projected_sale_price * 100, 2) as projected_margin_pct,
  -- A proxy (lithium hydroxide for ore) is not comparable by level, so no market margin is given.
  mp.price_ngn_tonne as market_price,
  (mp.price_ngn_tonne - t.procurement_price) * coalesce(v.verified_volume, t.expected_volume) as market_margin,
  round((mp.price_ngn_tonne - t.procurement_price) / mp.price_ngn_tonne * 100, 2) as market_margin_pct,
  round((mp.price_ngn_tonne - t.projected_sale_price) / t.projected_sale_price * 100, 2) as market_vs_projected_pct,
  -- What should have been procured by the date of the visit; null before the first target.
  pl.volume as planned_volume
from public.transactions t
left join lateral (select r.verified_volume, r.monitoring_date from public.live_reports r
  where r.transaction_id = t.id and r.verified_volume is not null
  order by r.monitoring_date desc, r.published_at desc limit 1) v on true
left join lateral (select case
    when v.monitoring_date >= t.end_date or not exists (select 1 from public.volume_targets x where x.transaction_id = t.id) then t.expected_volume
    else (select x.volume from public.volume_targets x where x.transaction_id = t.id and x.due_date <= v.monitoring_date
      order by x.due_date desc limit 1) end as volume) pl on true
left join lateral (select count(*)::int as total,
    count(*) filter (where m.status = 'completed')::int as completed,
    count(*) filter (where m.status = 'overdue')::int as overdue
  from public.milestone_status m where m.transaction_id = t.id) ms on true
left join lateral (select coalesce(sum(p.capital_deployed), 0) as capital_deployed, coalesce(sum(p.repaid), 0) as repaid,
    coalesce(sum(p.outstanding), 0) as outstanding, coalesce(sum(p.overdue), 0) as overdue
  from public.investment_positions p where p.transaction_id = t.id) f on true
left join lateral (select count(*)::int as open_alerts, count(*) filter (where x.severity = 'high')::int as high_alerts
  from public.alerts x where x.transaction_id = t.id and x.status = 'open') a on true
left join public.latest_prices mp on mp.commodity_id = t.commodity_id and not mp.is_proxy;

create function private.replace_volume_targets(tid uuid, targets jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.transactions;
begin
  select * into t from public.transactions where id = tid for update;
  if t.id is null then raise exception 'Transaction not found.'; end if;
  delete from public.volume_targets where transaction_id = tid;
  insert into public.volume_targets (transaction_id, due_date, volume)
    select tid, (x ->> 'due_date')::date, (x ->> 'volume')::numeric from jsonb_array_elements(coalesce(targets, '[]'::jsonb)) x;
  if exists (select 1 from public.volume_targets v where v.transaction_id = tid
      and (v.volume > t.expected_volume or v.due_date not between t.start_date and t.end_date)) then
    raise exception 'Volume targets must fall within the transaction dates and not exceed the expected volume.';
  end if;
  if exists (select 1 from (select v.volume, lag(v.volume) over (order by v.due_date) as earlier
      from public.volume_targets v where v.transaction_id = tid) s where s.volume <= s.earlier) then
    raise exception 'Volume targets are totals to date, so each must be higher than the one before.';
  end if;
end $$;

create or replace function private.evaluate_risks(tid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.transactions;
  p public.transaction_performance;
  q public.latest_prices;
  i record;
  live_report uuid;
  price_drop numeric;
begin
  select * into t from public.transactions where id = tid for update;
  select * into p from public.transaction_performance where transaction_id = tid;
  select * into q from public.latest_prices where commodity_id = t.commodity_id;
  select r.id into live_report from public.live_reports r
    where r.transaction_id = tid and r.verified_volume is not null
    order by r.monitoring_date desc, r.published_at desc limit 1;

  perform private.sync_alert(tid, null, 'procurement_shortfall',
    t.status = 'active' and p.shortfall_pct > t.deviation_threshold_pct,
    case when p.shortfall_pct >= 2 * t.deviation_threshold_pct then 'high' else 'medium' end,
    format('Procurement shortfall of %s%%', trim_scale(p.shortfall_pct)),
    format('Prudent verified %s tonnes against %s expected%s. The %s%% shortfall exceeds the agreed %s%% threshold.',
      trim_scale(p.verified_volume), trim_scale(p.planned_volume),
      case when p.planned_volume < t.expected_volume then ' by ' || to_char(p.verified_on, 'FMDD Mon YYYY') else '' end, trim_scale(p.shortfall_pct), trim_scale(t.deviation_threshold_pct)),
    p.shortfall_pct, t.deviation_threshold_pct, live_report);

  perform private.sync_alert(tid, null, 'milestone_overdue',
    t.status = 'active' and p.milestones_overdue > 0, 'medium',
    format('%s overdue milestone%s', p.milestones_overdue, case when p.milestones_overdue = 1 then '' else 's' end),
    (select 'Past due without verified completion: ' || string_agg(m.title, '; ' order by m.due_date)
      from public.milestone_status m where m.transaction_id = tid and m.status = 'overdue'),
    p.milestones_overdue, 0);

  for i in select * from public.investment_positions where transaction_id = tid loop
    perform private.sync_alert(tid, i.id, 'repayment_overdue', i.overdue > 0, 'high',
      'Principal repayment overdue',
      format('₦%s of scheduled principal under %s has not been received.', to_char(i.overdue, 'FM999,999,999,999,990'), i.agreement_ref),
      i.overdue, 0);
  end loop;

  -- Only a fresh, real, like-for-like price may raise an alert.
  price_drop := -p.market_vs_projected_pct;
  if q.id is null or not (q.is_stale or q.simulated or q.is_proxy) then
    perform private.sync_alert(tid, null, 'price_adverse',
      t.status = 'active' and price_drop > t.price_threshold_pct,
      case when p.market_price < t.procurement_price then 'high' else 'medium' end,
      format('Market price %s%% below projected sale price', trim_scale(price_drop)),
      format('%s quotes ₦%s per tonne against a projected ₦%s.', q.source,
        to_char(p.market_price, 'FM999,999,999,990'), to_char(t.projected_sale_price, 'FM999,999,999,990')),
      price_drop, t.price_threshold_pct);
  end if;
end $$;

create or replace function public.create_transaction(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  perform private.require_prudent();
  insert into public.transactions (reference, title, investee_id, commodity_id, activity, start_date, end_date,
    expected_volume, procurement_price, projected_sale_price, deviation_threshold_pct, price_threshold_pct, created_by)
  values (d ->> 'reference', d ->> 'title', (d ->> 'investee_id')::uuid, (d ->> 'commodity_id')::uuid, d ->> 'activity',
    (d ->> 'start_date')::date, (d ->> 'end_date')::date, (d ->> 'expected_volume')::numeric,
    (d ->> 'procurement_price')::numeric, (d ->> 'projected_sale_price')::numeric,
    (d ->> 'deviation_threshold_pct')::numeric, (d ->> 'price_threshold_pct')::numeric, auth.uid())
  returning id into tid;
  perform private.add_investment(tid, d -> 'investment');
  insert into public.milestones (transaction_id, title, due_date)
    select tid, m ->> 'title', (m ->> 'due_date')::date from jsonb_array_elements(d -> 'milestones') m;
  perform private.replace_volume_targets(tid, d -> 'volume_targets');
  perform private.evaluate_risks(tid);
  return tid;
end $$;

create or replace function public.update_transaction(tid uuid, d jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  update public.transactions set title = d ->> 'title', activity = d ->> 'activity', status = d ->> 'status',
    end_date = (d ->> 'end_date')::date, expected_volume = (d ->> 'expected_volume')::numeric,
    procurement_price = (d ->> 'procurement_price')::numeric, projected_sale_price = (d ->> 'projected_sale_price')::numeric,
    deviation_threshold_pct = (d ->> 'deviation_threshold_pct')::numeric, price_threshold_pct = (d ->> 'price_threshold_pct')::numeric
  where id = tid;
  if not found then raise exception 'Transaction not found.'; end if;
  if exists (select 1 from public.volume_targets v join public.transactions t on t.id = v.transaction_id
      where t.id = tid and (v.volume > t.expected_volume or v.due_date > t.end_date)) then
    raise exception 'A volume target is above the new expected volume or after the new end date. Change the targets first.';
  end if;
  perform private.evaluate_risks(tid);
end $$;

create function public.set_volume_targets(tid uuid, targets jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  perform private.replace_volume_targets(tid, targets);
  perform private.evaluate_risks(tid);
end $$;

create function public.add_milestone(tid uuid, title text, due_date date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  insert into public.milestones (transaction_id, title, due_date) values (tid, add_milestone.title, add_milestone.due_date);
  perform private.evaluate_risks(tid);
end $$;
-- The function above is now the only way to add one.
drop policy add on public.milestones;
revoke insert on public.milestones from authenticated;

revoke all on function private.replace_volume_targets(uuid, jsonb) from public;
revoke all on function public.set_volume_targets(uuid, jsonb), public.add_milestone(uuid, text, date) from public, anon;
grant execute on function public.set_volume_targets(uuid, jsonb), public.add_milestone(uuid, text, date) to authenticated;

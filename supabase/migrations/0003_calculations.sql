-- Every figure in the app is derived here. security_invoker makes the caller's
-- row-level security apply, so an investor's totals only ever include its own money.

create view public.investment_positions with (security_invoker = true) as
select i.id, i.transaction_id, i.investor_id, i.agreement_ref, i.obligations_end, i.access_ended_at,
  i.capital_deployed,
  coalesce(p.repaid, 0) as repaid,
  i.capital_deployed - coalesce(p.repaid, 0) as outstanding,
  greatest(coalesce(s.due_to_date, 0) - coalesce(p.repaid, 0), 0) as overdue
from public.investments i
left join lateral (select sum(r.amount) as repaid from public.repayments r where r.investment_id = i.id) p on true
left join lateral (select sum(q.amount) as due_to_date from public.repayment_schedule q
  where q.investment_id = i.id and q.due_date < current_date) s on true;

-- Reports that currently count: published and not replaced by a published amendment.
create view public.live_reports with (security_invoker = true) as
select * from public.monitoring_reports where status = 'published' and superseded_by is null;

create view public.milestone_status with (security_invoker = true) as
select m.id, m.transaction_id, m.title, m.due_date, c.completed_on,
  case when c.completed_on is not null then 'completed'
       when m.due_date < current_date then 'overdue'
       else 'pending' end as status
from public.milestones m
left join lateral (select min(r.monitoring_date) as completed_on
  from public.report_milestones rm join public.live_reports r on r.id = rm.report_id
  where rm.milestone_id = m.id) c on true;

-- Preferred source first, unless it has gone stale while another is fresh.
create view public.latest_prices with (security_invoker = true) as
select distinct on (q.commodity_id) q.*,
  q.as_of < now() - make_interval(days => q.max_age_days) as is_stale
from public.price_quotes q
order by q.commodity_id, q.simulated,
  (q.as_of < now() - make_interval(days => q.max_age_days)), q.priority, q.as_of desc;

create view public.transaction_performance with (security_invoker = true) as
select t.id as transaction_id,
  t.expected_volume,
  v.verified_volume,
  v.monitoring_date as verified_on,
  case when v.verified_volume is not null
    then round((t.expected_volume - v.verified_volume) / t.expected_volume * 100, 2) end as shortfall_pct,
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
  round((mp.price_ngn_tonne - t.projected_sale_price) / t.projected_sale_price * 100, 2) as market_vs_projected_pct
from public.transactions t
left join lateral (select r.verified_volume, r.monitoring_date from public.live_reports r
  where r.transaction_id = t.id and r.verified_volume is not null
  order by r.monitoring_date desc, r.published_at desc limit 1) v on true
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

revoke all on public.investment_positions, public.live_reports, public.milestone_status,
  public.latest_prices, public.transaction_performance from anon, authenticated;
grant select on public.investment_positions, public.live_reports, public.milestone_status,
  public.latest_prices, public.transaction_performance to authenticated, service_role;

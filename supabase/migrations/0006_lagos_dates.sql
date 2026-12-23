-- "Today" is the date in Nigeria, as shown in the app. The server clock is UTC, an hour behind,
-- so between midnight and 1 a.m. in Lagos it treated today's date as being in the future.

create function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Lagos')::date $$;
revoke all on function private.today() from public;
grant execute on function private.today() to authenticated, service_role;

create or replace view public.investment_positions with (security_invoker = true) as
select i.id, i.transaction_id, i.investor_id, i.agreement_ref, i.obligations_end, i.access_ended_at,
  i.capital_deployed,
  coalesce(p.repaid, 0) as repaid,
  i.capital_deployed - coalesce(p.repaid, 0) as outstanding,
  greatest(coalesce(s.due_to_date, 0) - coalesce(p.repaid, 0), 0) as overdue
from public.investments i
left join lateral (select sum(r.amount) as repaid from public.repayments r where r.investment_id = i.id) p on true
left join lateral (select sum(q.amount) as due_to_date from public.repayment_schedule q
  where q.investment_id = i.id and q.due_date < private.today()) s on true;

create or replace view public.milestone_status with (security_invoker = true) as
select m.id, m.transaction_id, m.title, m.due_date, c.completed_on,
  case when c.completed_on is not null then 'completed'
       when m.due_date < private.today() then 'overdue'
       else 'pending' end as status
from public.milestones m
left join lateral (select min(r.monitoring_date) as completed_on
  from public.report_milestones rm join public.live_reports r on r.id = rm.report_id
  where rm.milestone_id = m.id) c on true;

-- current_date follows this setting inside each function.
alter function public.save_report(uuid, uuid, jsonb) set timezone = 'Africa/Lagos';
alter function public.record_repayment(uuid, numeric, date, text) set timezone = 'Africa/Lagos';
alter function public.record_manual_price(uuid, numeric, text, date) set timezone = 'Africa/Lagos';
alter function public.end_investor_access(uuid) set timezone = 'Africa/Lagos';

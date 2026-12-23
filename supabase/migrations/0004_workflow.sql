-- State changes that carry rules. Each function is one database transaction:
-- publishing a report and raising its alert either both happen or neither does.

create function private.require_prudent() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_prudent() then
    raise exception 'Only Prudent staff can do this.' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- risk rules
create function private.sync_alert(tid uuid, inv uuid, rule_name text, breached boolean, sev text,
  head text, body text, metric numeric, threshold numeric, rid uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare existing uuid;
begin
  select a.id into existing from public.alerts a
    where a.transaction_id = tid and a.rule = rule_name and a.status = 'open' and a.investment_id is not distinct from inv;
  if coalesce(breached, false) then
    if existing is null then
      insert into public.alerts (transaction_id, investment_id, report_id, rule, severity, title, detail, metric_value, threshold_value)
      values (tid, inv, rid, rule_name, sev, head, body, metric, threshold) on conflict do nothing;
    else
      update public.alerts set severity = sev, title = head, detail = body, metric_value = metric,
        threshold_value = threshold, report_id = rid where id = existing;
    end if;
  elsif existing is not null then
    update public.alerts set status = 'resolved', resolved_at = now() where id = existing;
  end if;
end $$;

create function private.evaluate_risks(tid uuid) returns void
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
    format('Prudent verified %s tonnes against %s expected. The %s%% shortfall exceeds the agreed %s%% threshold.',
      trim_scale(p.verified_volume), trim_scale(t.expected_volume), trim_scale(p.shortfall_pct), trim_scale(t.deviation_threshold_pct)),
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

-- Called by the scheduled price job.
create function public.evaluate_all_risks() returns int
language plpgsql security definer set search_path = '' as $$
declare t record; n int := 0;
begin
  for t in select id from public.transactions loop
    perform private.evaluate_risks(t.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- transactions
create function private.add_investment(tid uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare iid uuid; scheduled numeric;
begin
  insert into public.investments (transaction_id, investor_id, capital_deployed, agreement_ref, obligations_end)
  values (tid, (d ->> 'investor_id')::uuid, (d ->> 'capital_deployed')::numeric, d ->> 'agreement_ref', (d ->> 'obligations_end')::date)
  returning id into iid;
  insert into public.repayment_schedule (investment_id, due_date, amount)
    select iid, (s ->> 'due_date')::date, (s ->> 'amount')::numeric
    from jsonb_array_elements(coalesce(d -> 'schedule', '[]'::jsonb)) s;
  select sum(amount) into scheduled from public.repayment_schedule where investment_id = iid;
  if scheduled > (d ->> 'capital_deployed')::numeric then
    raise exception 'Scheduled repayments exceed the capital deployed.';
  end if;
  return iid;
end $$;

create function public.create_transaction(d jsonb) returns uuid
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
  perform private.evaluate_risks(tid);
  return tid;
end $$;

create function public.assign_investor(tid uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare iid uuid;
begin
  perform private.require_prudent();
  iid := private.add_investment(tid, d);
  perform private.evaluate_risks(tid);
  return iid;
end $$;

create function public.update_transaction(tid uuid, d jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  update public.transactions set title = d ->> 'title', activity = d ->> 'activity', status = d ->> 'status',
    end_date = (d ->> 'end_date')::date, expected_volume = (d ->> 'expected_volume')::numeric,
    procurement_price = (d ->> 'procurement_price')::numeric, projected_sale_price = (d ->> 'projected_sale_price')::numeric,
    deviation_threshold_pct = (d ->> 'deviation_threshold_pct')::numeric, price_threshold_pct = (d ->> 'price_threshold_pct')::numeric
  where id = tid;
  if not found then raise exception 'Transaction not found.'; end if;
  perform private.evaluate_risks(tid);
end $$;

create function public.end_investor_access(iid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.investment_positions;
begin
  perform private.require_prudent();
  perform 1 from public.investments where id = iid for update;
  select * into p from public.investment_positions where id = iid;
  if p.id is null then raise exception 'Investment not found.'; end if;
  if p.outstanding > 0 or p.obligations_end >= current_date then
    raise exception 'Access is contractual: it can end only after the principal is fully repaid and the agreement end date has passed.';
  end if;
  update public.investments set access_ended_at = now(), access_ended_by = auth.uid() where id = iid and access_ended_at is null;
end $$;

create function public.record_repayment(iid uuid, amount numeric, paid_on date, payment_ref text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.investment_positions; rid uuid;
begin
  perform private.require_prudent();
  -- Lock the investment so two simultaneous repayments cannot overshoot the balance.
  perform 1 from public.investments i where i.id = iid for update;
  select * into p from public.investment_positions v where v.id = iid;
  if p.id is null then raise exception 'Investment not found.'; end if;
  if record_repayment.paid_on > current_date then raise exception 'The payment date cannot be in the future.'; end if;
  if record_repayment.amount > p.outstanding then
    raise exception 'Repayment exceeds the outstanding principal of ₦%.', to_char(p.outstanding, 'FM999,999,999,999,990');
  end if;
  insert into public.repayments (investment_id, amount, paid_on, payment_ref, created_by)
  values (iid, record_repayment.amount, record_repayment.paid_on, record_repayment.payment_ref, auth.uid()) returning id into rid;
  perform private.evaluate_risks(p.transaction_id);
  return rid;
end $$;

-- ---------------------------------------------------------------- reports
create function public.save_report(rid uuid, tid uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.monitoring_reports; result uuid := rid;
begin
  perform private.require_prudent();
  if (d ->> 'monitoring_date')::date > current_date then raise exception 'The monitoring date cannot be in the future.'; end if;
  if rid is null then
    insert into public.monitoring_reports (transaction_id, title, monitoring_date, findings, observations, verified_volume, created_by)
    values (tid, d ->> 'title', (d ->> 'monitoring_date')::date, d ->> 'findings', d ->> 'observations', (d ->> 'verified_volume')::numeric, auth.uid())
    returning id into result;
  else
    select * into r from public.monitoring_reports where id = rid for update;
    if r.id is null or r.transaction_id <> tid then raise exception 'Report not found.'; end if;
    if r.status <> 'draft' then raise exception 'Only a draft can be edited.'; end if;
    update public.monitoring_reports set title = d ->> 'title', monitoring_date = (d ->> 'monitoring_date')::date,
      findings = d ->> 'findings', observations = d ->> 'observations', verified_volume = (d ->> 'verified_volume')::numeric
    where id = rid;
    delete from public.report_milestones where report_id = rid;
  end if;
  insert into public.report_milestones (report_id, milestone_id)
    select result, m.id from public.milestones m
    where m.transaction_id = tid and m.id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'milestone_ids', '[]'::jsonb)) x);
  return result;
end $$;

create function public.verify_report(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  update public.monitoring_reports set status = 'verified', verified_by = auth.uid(), verified_at = now()
    where id = rid and status = 'draft';
  if not found then raise exception 'Only a draft can be verified.'; end if;
end $$;

create function public.return_report_to_draft(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  update public.monitoring_reports set status = 'draft', verified_by = null, verified_at = null
    where id = rid and status = 'verified';
  if not found then raise exception 'Only a verified, unpublished report can return to draft.'; end if;
end $$;

create function public.publish_report(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.monitoring_reports;
begin
  perform private.require_prudent();
  update public.monitoring_reports set status = 'published', published_by = auth.uid(), published_at = now()
    where id = rid and status = 'verified' returning * into r;
  if r.id is null then raise exception 'A report must be verified before it is published.'; end if;
  if r.amends_id is not null then
    update public.monitoring_reports set superseded_by = rid where id = r.amends_id;
  end if;
  perform private.evaluate_risks(r.transaction_id);
end $$;

create function public.amend_report(rid uuid, reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.monitoring_reports; nid uuid;
begin
  perform private.require_prudent();
  select * into r from public.monitoring_reports where id = rid for update;
  if r.status is distinct from 'published' or r.superseded_by is not null then
    raise exception 'Only the current published version can be amended.';
  end if;
  if exists (select 1 from public.monitoring_reports where amends_id = rid) then
    raise exception 'An amendment to this report is already in progress.';
  end if;
  insert into public.monitoring_reports (transaction_id, version, amends_id, amendment_reason, title, monitoring_date, findings, observations, verified_volume, created_by)
  values (r.transaction_id, r.version + 1, rid, reason, r.title, r.monitoring_date, r.findings, r.observations, r.verified_volume, auth.uid())
  returning id into nid;
  insert into public.report_milestones select nid, milestone_id from public.report_milestones where report_id = rid;
  insert into public.evidence (report_id, kind, file_name, storage_path, mime_type, size_bytes, uploaded_by, uploaded_at)
    select nid, kind, file_name, storage_path, mime_type, size_bytes, uploaded_by, uploaded_at from public.evidence where report_id = rid;
  return nid;
end $$;

-- ---------------------------------------------------------------- alerts
create function public.raise_alert(tid uuid, severity text, title text, detail text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare aid uuid;
begin
  perform private.require_prudent();
  insert into public.alerts (transaction_id, rule, severity, title, detail)
  values (tid, 'manual', raise_alert.severity, raise_alert.title, raise_alert.detail) returning id into aid;
  return aid;
end $$;

create function public.resolve_alert(aid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  update public.alerts set status = 'resolved', resolved_at = now() where id = aid and status = 'open' and rule = 'manual';
  if not found then raise exception 'Automatic alerts close when the underlying figures recover.'; end if;
end $$;

-- ---------------------------------------------------------------- execute rights
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on function private.require_prudent(), private.evaluate_risks(uuid), private.add_investment(uuid, jsonb),
  private.sync_alert(uuid, uuid, text, boolean, text, text, text, numeric, numeric, uuid) from public;
grant execute on function public.create_transaction(jsonb), public.assign_investor(uuid, jsonb),
  public.update_transaction(uuid, jsonb), public.end_investor_access(uuid),
  public.record_repayment(uuid, numeric, date, text), public.save_report(uuid, uuid, jsonb),
  public.verify_report(uuid), public.return_report_to_draft(uuid), public.publish_report(uuid),
  public.amend_report(uuid, text), public.raise_alert(uuid, text, text, text), public.resolve_alert(uuid) to authenticated;
grant execute on function public.evaluate_all_risks() to service_role;

insert into public.commodities (slug, name) values
  ('sesame', 'Sesame'), ('soybeans', 'Soybeans'), ('lithium', 'Lithium');

-- Staff may enter a quote obtained by phone or from a dealer, for example where no licensed feed exists.
create function public.record_manual_price(commodity uuid, price numeric, source text, as_of date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_prudent();
  if record_manual_price.as_of > current_date then raise exception 'The quote date cannot be in the future.'; end if;
  insert into public.price_quotes (commodity_id, source, source_url, instrument, price, currency, unit, fx_rate, price_ngn_tonne, as_of, max_age_days)
  values (commodity, record_manual_price.source, '', 'Quote entered by Prudent', record_manual_price.price, 'NGN', 'tonne', 1,
    record_manual_price.price, record_manual_price.as_of, 14)
  on conflict (commodity_id, source, as_of) do update set price = excluded.price, price_ngn_tonne = excluded.price_ngn_tonne, fetched_at = now();
  perform private.evaluate_risks(t.id) from public.transactions t where t.commodity_id = commodity;
end $$;
revoke all on function public.record_manual_price(uuid, numeric, text, date) from public, anon;
grant execute on function public.record_manual_price(uuid, numeric, text, date) to authenticated;

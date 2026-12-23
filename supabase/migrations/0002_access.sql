-- Who may see and change what. Investors and investees have no write access at all,
-- which is also why an investee cannot revoke an investor's access.

create function private.is_prudent() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'prudent')
$$;

create function private.my_org(want text) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.organisation_id from public.profiles p where p.id = auth.uid() and p.role = want
$$;

create function private.owns_transaction(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.transactions t
    where t.id = tid and t.investee_id = private.my_org('investee'))
$$;

create function private.can_view_transaction(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_prudent() or private.owns_transaction(tid)
    or exists (select 1 from public.investments i
      where i.transaction_id = tid and i.investor_id = private.my_org('investor') and i.access_ended_at is null)
$$;

create function private.can_view_investment(iid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_prudent() or exists (select 1 from public.investments i where i.id = iid
    and (private.owns_transaction(i.transaction_id)
      or (i.investor_id = private.my_org('investor') and i.access_ended_at is null)))
$$;

create function private.can_view_report(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_prudent() or exists (select 1 from public.monitoring_reports r
    where r.id = rid and r.status = 'published' and private.can_view_transaction(r.transaction_id))
$$;

create function private.can_view_org(oid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_prudent()
    or oid = private.my_org('investor') or oid = private.my_org('investee')
    -- an investor sees the investees it finances
    or exists (select 1 from public.transactions t join public.investments i on i.transaction_id = t.id
      where t.investee_id = oid and i.investor_id = private.my_org('investor') and i.access_ended_at is null)
    -- an investee sees the investors who can read its records
    or exists (select 1 from public.transactions t join public.investments i on i.transaction_id = t.id
      where i.investor_id = oid and t.investee_id = private.my_org('investee'))
$$;

create function private.can_view_evidence_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_prudent() or exists (select 1 from public.evidence e
    where e.storage_path = path and private.can_view_report(e.report_id))
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.is_prudent(), private.my_org(text), private.owns_transaction(uuid),
  private.can_view_transaction(uuid), private.can_view_investment(uuid), private.can_view_report(uuid),
  private.can_view_org(uuid), private.can_view_evidence_file(text) to authenticated, service_role;

-- Start from nothing, then grant explicitly.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy read on public.organisations for select to authenticated using (private.can_view_org(id));
create policy read on public.profiles for select to authenticated
  using (id = auth.uid() or role = 'prudent' or private.is_prudent()); -- staff names appear in report history
create policy read on public.commodities for select to authenticated using (true);
create policy read on public.price_quotes for select to authenticated using (true);
create policy read on public.price_source_status for select to authenticated using (true);
create policy read on public.transactions for select to authenticated using (private.can_view_transaction(id));
create policy read on public.milestones for select to authenticated using (private.can_view_transaction(transaction_id));
create policy read on public.investments for select to authenticated using (private.can_view_investment(id));
create policy read on public.repayment_schedule for select to authenticated using (private.can_view_investment(investment_id));
create policy read on public.repayments for select to authenticated using (private.can_view_investment(investment_id));
create policy read on public.monitoring_reports for select to authenticated using (private.can_view_report(id));
create policy read on public.report_milestones for select to authenticated using (private.can_view_report(report_id));
create policy read on public.evidence for select to authenticated using (private.can_view_report(report_id));
create policy read on public.alerts for select to authenticated using (
  private.can_view_transaction(transaction_id)
  and (investment_id is null or private.can_view_investment(investment_id)));
create policy read on public.recommendations for select to authenticated using (
  private.can_view_transaction(transaction_id)
  and (alert_id is null or exists (select 1 from public.alerts a where a.id = alert_id)));
create policy read on public.audit_events for select to authenticated using (private.is_prudent());

-- Simple records Prudent writes directly. Everything with rules goes through 0004_workflow.sql.
grant insert, update on public.organisations to authenticated;
grant insert on public.milestones, public.recommendations to authenticated;
grant update (status) on public.recommendations to authenticated;
grant insert, delete on public.evidence to authenticated;
create policy add on public.organisations for insert to authenticated with check (private.is_prudent());
create policy edit on public.organisations for update to authenticated using (private.is_prudent()) with check (private.is_prudent());
create policy add on public.milestones for insert to authenticated with check (private.is_prudent());
create policy add on public.recommendations for insert to authenticated with check (private.is_prudent() and created_by = auth.uid());
create policy edit on public.recommendations for update to authenticated using (private.is_prudent()) with check (private.is_prudent());
create policy add on public.evidence for insert to authenticated with check (private.is_prudent() and uploaded_by = auth.uid());
create policy remove on public.evidence for delete to authenticated using (private.is_prudent());

-- Evidence files: private bucket, readable only when the matching report is.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and private.can_view_evidence_file(name));
create policy evidence_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and private.is_prudent());

import Link from "next/link";
import { notFound } from "next/navigation";
import { addMilestone, addRecommendation, amendReport, assignInvestor, endInvestorAccess, raiseAlert, recordRepayment, resolveAlert, setRecommendationStatus, setVolumeTargets, updateTransaction } from "@/app/prudent/actions";
import { AuditList } from "@/components/audit-list";
import { Empty, Facts, Figures, PageHeader, Pill, Section, statusTone } from "@/components/bits";
import { ActionButton, Area, Field, FormDialog, MoneyField, Select } from "@/components/form";
import { QuoteCard } from "@/components/market";
import { ExposureRail, VolumeRail } from "@/components/rails";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { getMarket, getTransaction, listAudit, listOrganisations, type TransactionDetail } from "@/lib/data";
import { date, dateTime, label, naira, nairaShort, pct, today, tonnes } from "@/lib/format";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EvidenceList, ReportArticle } from "./report-article";
import { TargetRows } from "./target-rows";

export type TransactionPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };
const TABS = [["overview", "Overview"], ["reports", "Reports and evidence"], ["repayments", "Repayments"], ["risks", "Risks and advice"], ["market", "Market"], ["history", "History"]] as const;

export async function TransactionPage({ params, searchParams, role }: TransactionPageProps & { role: Role }) {
  await requireRole(role);
  const { id } = await params;
  const d = await getTransaction(id);
  if (!d) notFound();
  const t = d.transaction, staff = role === "prudent";
  const tabs = TABS.filter(([k]) => staff || k !== "history");
  const wanted = (await searchParams).tab;
  const tab = tabs.find(([k]) => k === wanted)?.[0] ?? "overview";
  const open = d.alerts.filter((a) => a.status === "open").length;
  return (
    <>
      <PageHeader title={t.title} sub={<>{t.reference}. {t.commodity.name}, owned by {t.investee.name} <Pill tone={statusTone(t.status)}>{label(t.status)}</Pill></>}>
        {staff && <EditTransaction d={d} />}
        {staff && <Button asChild size="sm"><Link href={`/prudent/transactions/${id}/reports/new`}>New report</Link></Button>}
      </PageHeader>
      <nav aria-label="Transaction sections" className="mb-6 flex gap-1 overflow-x-auto border-b">
        {tabs.map(([k, text]) => (
          <Link key={k} href={`?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined}
            className={cn("-mb-px border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground", tab === k && "border-primary font-medium text-foreground")}>
            {text}{k === "risks" && open > 0 && <span className="ml-1.5 text-destructive">({open})</span>}
          </Link>
        ))}
      </nav>
      {tab === "overview" && <Overview d={d} role={role} />}
      {tab === "reports" && <Reports d={d} staff={staff} />}
      {tab === "repayments" && <Repayments d={d} staff={staff} />}
      {tab === "risks" && <Risks d={d} staff={staff} role={role} />}
      {tab === "market" && <Market d={d} />}
      {tab === "history" && <Section title="Full history"><AuditList events={await listAudit(id)} /></Section>}
    </>
  );
}

function EditTransaction({ d: { transaction: t } }: { d: TransactionDetail }) {
  return (
    <FormDialog trigger="Edit terms" title="Edit transaction terms" description="Changes are recorded in the history and the risk rules run again." submit="Save changes" action={updateTransaction.bind(null, t.id)}>
      <Field label="Title" name="title" required defaultValue={t.title} />
      <Field label="Commercial activity" name="activity" required defaultValue={t.activity} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Status" name="status" defaultValue={t.status} options={[["active", "Active"], ["completed", "Completed"]]} />
        <Field label="End date" name="end_date" type="date" required defaultValue={t.end_date} />
        <Field label="Expected volume (tonnes)" name="expected_volume" type="number" required defaultValue={t.expected_volume} />
        <MoneyField label="Procurement price (₦/t)" name="procurement_price" required defaultValue={t.procurement_price} />
        <MoneyField label="Projected sale price (₦/t)" name="projected_sale_price" required defaultValue={t.projected_sale_price} />
        <Field label="Volume shortfall limit (%)" name="deviation_threshold_pct" type="number" required defaultValue={t.deviation_threshold_pct} />
        <Field label="Price fall limit (%)" name="price_threshold_pct" type="number" required defaultValue={t.price_threshold_pct} />
      </div>
    </FormDialog>
  );
}

async function Overview({ d, role }: { d: TransactionDetail; role: Role }) {
  const t = d.transaction, p = t.performance, staff = role === "prudent";
  const investors = staff ? (await listOrganisations()).filter((o) => o.kind === "investor" && !d.positions.some((x) => x.investor_id === o.id)).map((o): [string, string] => [o.id, o.name]) : [];
  return (
    <div className="grid gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Verified volume against plan"><VolumeRail p={p} threshold={t.deviation_threshold_pct} /></Section>
        <Section title="Principal"><ExposureRail deployed={p.capital_deployed} repaid={p.repaid} outstanding={p.outstanding} />
          {p.repayment_overdue > 0 && <p className="mt-2 text-sm font-medium text-destructive">{naira(p.repayment_overdue)} overdue</p>}</Section>
      </div>
      <Section title="Milestones" action={staff && (
        <FormDialog trigger="Add milestone" title="Add milestone" submit="Add milestone" action={addMilestone.bind(null, t.id)}>
          <Field label="Milestone" name="title" required /><Field label="Due date" name="due_date" type="date" required />
        </FormDialog>)}>
        <ol className="divide-y">
          {d.milestones.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div><p className="font-medium">{m.title}</p><p className="text-sm text-muted-foreground">Due {date(m.due_date)}{m.completed_on && `, verified complete ${date(m.completed_on)}`}</p></div>
              <Pill tone={statusTone(m.status)}>{label(m.status)}</Pill>
            </li>
          ))}
        </ol>
      </Section>
      {(staff || d.targets.length > 0) && (
        <Section title="Volume targets" action={staff && (
          <FormDialog trigger="Edit targets" title="Edit volume targets" description="Enter the total due by each date. The risk rules run again when you save." submit="Save targets" action={setVolumeTargets.bind(null, t.id)}>
            <TargetRows initial={d.targets} />
          </FormDialog>)}>
          {d.targets.length ? (
            <ul className="divide-y text-sm">{d.targets.map((x) => <li key={x.due_date} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span>By {date(x.due_date)}</span><span className="font-medium">{tonnes(x.volume)}</span></li>)}</ul>
          ) : <Empty>No staged targets. Each visit is compared with the full expected volume.</Empty>}
        </Section>
      )}
      <Section title="Agreed terms">
        <Facts items={[
          ["Commercial activity", t.activity], ["Period", `${date(t.start_date)} to ${date(t.end_date)}`], ["Expected volume", tonnes(t.expected_volume)],
          ["Volume shortfall limit", pct(t.deviation_threshold_pct)], ["Procurement price", `${naira(t.procurement_price)} per tonne`], ["Projected sale price", `${naira(t.projected_sale_price)} per tonne`],
        ]} />
      </Section>
      <Section title="Ownership and access" action={staff && investors.length > 0 && (
        <FormDialog trigger="Add investor" title="Add an investor" description="Gives this investor access under their agreement." submit="Add investor" action={assignInvestor.bind(null, t.id)}>
          <Select label="Investor" name="investor_id" required placeholder="Choose an investor" options={investors} />
          <MoneyField label="Capital deployed (₦)" name="capital_deployed" required /><Field label="Investment agreement reference" name="agreement_ref" required />
          <Field label="Principal due date" name="due_date" type="date" required /><Field label="Obligations end" name="obligations_end" type="date" required />
        </FormDialog>)}>
        <ul className="divide-y text-sm">
          <li className="flex items-start justify-between gap-3 pb-3"><div><p className="font-medium">{t.investee.name}</p><p className="text-muted-foreground">Owner of the underlying records</p></div><Pill>Owner</Pill></li>
          <li className="flex items-start justify-between gap-3 py-3"><div><p className="font-medium">Prudent Monitoring</p><p className="text-muted-foreground">Collects, verifies and publishes independently</p></div><Pill>Record keeper</Pill></li>
          {d.positions.map((x) => (
            <li key={x.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div><p className="font-medium">{d.orgName[x.investor_id]}</p><p className="text-muted-foreground">Access under {x.agreement_ref}, with obligations until {date(x.obligations_end)}</p></div>
              <div className="flex items-center gap-2">
                <Pill tone={x.access_ended_at ? "neutral" : "good"}>{x.access_ended_at ? `Ended ${date(x.access_ended_at)}` : "Has access"}</Pill>
                {staff && !x.access_ended_at && <ActionButton size="sm" variant="ghost" confirm="End this investor's access to the record?" action={endInvestorAccess.bind(null, x.id)}>End access</ActionButton>}
              </div>
            </li>
          ))}
        </ul>
        {role === "investee" && <p className="text-sm text-muted-foreground">Investor access is a contract term and cannot be withdrawn while obligations remain in effect.</p>}
      </Section>
    </div>
  );
}

function Reports({ d, staff }: { d: TransactionDetail; staff: boolean }) {
  if (!d.reports.length) return <Section title="Reports"><Empty>{staff ? "No reports yet. Create one after a monitoring visit." : "Prudent has not published a report for this transaction yet."}</Empty></Section>;
  return (
    <div className="grid gap-6">
      {d.reports.map((r) => (
        <Section key={r.id} title={r.title} className={r.superseded_by ? "opacity-75" : undefined} action={
          <div className="flex flex-wrap items-center gap-2">
            <Pill>Version {r.version}</Pill>
            <Pill tone={r.superseded_by ? "neutral" : statusTone(r.status)}>{r.superseded_by ? "Replaced by amendment" : label(r.status)}</Pill>
            {staff && r.status !== "published" && <Button asChild size="sm" variant="outline"><Link href={`/prudent/transactions/${r.transaction_id}/reports/${r.id}`}>Open</Link></Button>}
            {staff && r.status === "published" && !r.superseded_by && !d.reports.some((x) => x.amends_id === r.id) && (
              <FormDialog trigger="Amend" title="Amend this report" description="The published version stays in force until the amendment is verified and published." submit="Start amendment" action={amendReport.bind(null, r.transaction_id, r.id)}>
                <Area label="Reason for the amendment" name="reason" required rows={3} />
              </FormDialog>
            )}
          </div>}>
          <ReportArticle r={r} d={d} />
          <div className="mt-4 border-t pt-4"><h3 className="mb-2 text-sm font-medium">Supporting evidence</h3><EvidenceList items={r.evidence} /></div>
        </Section>
      ))}
    </div>
  );
}

function Repayments({ d, staff }: { d: TransactionDetail; staff: boolean }) {
  const p = d.transaction.performance;
  const open = d.positions.filter((x) => x.outstanding > 0);
  const investor = (iid: string) => d.orgName[d.positions.find((x) => x.id === iid)?.investor_id ?? ""];
  return (
    <div className="grid gap-6">
      <Figures items={[
        { label: "Capital deployed", value: nairaShort(p.capital_deployed) }, { label: "Principal repaid", value: nairaShort(p.repaid) },
        { label: "Outstanding", value: nairaShort(p.outstanding) }, { label: "Overdue", value: nairaShort(p.repayment_overdue), tone: p.repayment_overdue ? "bad" : undefined },
      ]} />
      <Section title="Payments received" action={staff && open.length > 0 && (
        <FormDialog trigger="Record repayment" variant="default" title="Record a principal repayment" submit="Record repayment" action={recordRepayment}>
          <Select label="Investor repaid" name="investment_id" required defaultValue={open[0].id} options={open.map((x) => [x.id, `${d.orgName[x.investor_id]} (${nairaShort(x.outstanding)} outstanding)`])} />
          <MoneyField label="Amount (₦)" name="amount" required /><Field label="Date received" name="paid_on" type="date" max={today()} defaultValue={today()} required />
          <Field label="Payment reference" name="payment_ref" required hint="From the bank statement. Each reference can be used once." />
        </FormDialog>)}>
        {d.repayments.length ? (
          <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Investor</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
            <TableBody>{d.repayments.map((r) => <TableRow key={r.id}><TableCell>{date(r.paid_on)}</TableCell><TableCell>{investor(r.investment_id)}</TableCell><TableCell>{r.payment_ref}</TableCell><TableCell className="text-right font-medium">{naira(r.amount)}</TableCell></TableRow>)}</TableBody></Table>
        ) : <Empty>No principal has been repaid yet.</Empty>}
      </Section>
      <Section title="Agreed repayment schedule">
        {d.schedule.length ? (
          <Table><TableHeader><TableRow><TableHead>Due</TableHead><TableHead>Investor</TableHead><TableHead className="text-right">Principal due</TableHead></TableRow></TableHeader>
            <TableBody>{d.schedule.map((s) => <TableRow key={s.id}><TableCell>{date(s.due_date)}</TableCell><TableCell>{investor(s.investment_id)}</TableCell><TableCell className="text-right">{naira(s.amount)}</TableCell></TableRow>)}</TableBody></Table>
        ) : <Empty>No repayment dates were agreed.</Empty>}
      </Section>
    </div>
  );
}

function Risks({ d, staff, role }: { d: TransactionDetail; staff: boolean; role: Role }) {
  const open = d.alerts.filter((a) => a.status === "open");
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Section title="Risk alerts" action={staff && (
        <FormDialog trigger="Raise alert" title="Raise an alert" description="For risks the automatic rules do not cover. Both parties see it at once." submit="Raise alert" action={raiseAlert.bind(null, d.transaction.id)}>
          <Field label="Title" name="title" required /><Area label="What is the risk?" name="detail" required rows={3} />
          <Select label="Severity" name="severity" defaultValue="medium" options={[["medium", "Medium"], ["high", "High"]]} />
        </FormDialog>)}>
        {d.alerts.length ? (
          <ul className="divide-y">{d.alerts.map((a) => (
            <li key={a.id} className={cn("py-3 first:pt-0 last:pb-0", a.status === "resolved" && "text-muted-foreground")}>
              <div className="flex items-start justify-between gap-3"><p className="font-medium">{a.title}</p><Pill tone={statusTone(a.status === "open" ? a.severity : "resolved")}>{a.status === "open" ? label(a.severity) : "Resolved"}</Pill></div>
              <p className="mt-1 text-sm">{a.detail}</p>
              <p className="mt-1 text-xs text-muted-foreground">{a.rule === "manual" ? "Raised by Prudent" : "Raised automatically"} {dateTime(a.created_at)}{a.resolved_at && `, resolved ${dateTime(a.resolved_at)}`}</p>
              {staff && a.rule === "manual" && a.status === "open" && <ActionButton size="sm" variant="outline" className="mt-2" action={resolveAlert.bind(null, a.id)}>Mark resolved</ActionButton>}
            </li>
          ))}</ul>
        ) : <Empty>No risks have been identified.</Empty>}
      </Section>
      <Section title="Recommendations" action={staff && (
        <FormDialog trigger="Add recommendation" title="Add a recommendation" description="Visible to both the investor and the investee." submit="Share recommendation" action={addRecommendation.bind(null, d.transaction.id)}>
          <Field label="Title" name="title" required /><Area label="Recommended action" name="body" required rows={4} />
          <Select label="Action by" name="action_owner" defaultValue="investee" options={[["investee", "Investee"], ["investor", "Investor"], ["prudent", "Prudent"]]} />
          <Select label="Related alert (optional)" name="alert_id" placeholder="None" options={open.map((a) => [a.id, a.title])} /><Field label="Due date (optional)" name="due_date" type="date" />
        </FormDialog>)}>
        {d.recommendations.length ? (
          <ul className="divide-y">{d.recommendations.map((r) => (
            <li key={r.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3"><p className="font-medium">{r.title}</p><Pill tone={statusTone(r.status)}>{label(r.status)}</Pill></div>
              <p className="mt-1 text-sm whitespace-pre-line">{r.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">Action by {r.action_owner === role ? "you" : r.action_owner}{r.due_date && `, due ${date(r.due_date)}`}. Shared {date(r.created_at)}</p>
              {staff && r.status !== "done" && <div className="mt-2 flex gap-2">
                {r.status === "open" && <ActionButton size="sm" variant="outline" action={setRecommendationStatus.bind(null, r.id, "in_progress")}>Mark in progress</ActionButton>}
                <ActionButton size="sm" variant="outline" action={setRecommendationStatus.bind(null, r.id, "done")}>Mark done</ActionButton></div>}
            </li>
          ))}</ul>
        ) : <Empty>No recommendations yet.</Empty>}
      </Section>
    </div>
  );
}

async function Market({ d }: { d: TransactionDetail }) {
  const t = d.transaction, p = t.performance;
  const { items: [item] } = await getMarket([t.commodity_id]);
  const q = item.latest;
  return (
    <div className="grid gap-6">
      <Section title="Estimated margin">
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Sale price used</TableHead><TableHead className="text-right">Price per tonne</TableHead><TableHead className="text-right">Margin</TableHead><TableHead className="text-right">Margin %</TableHead></TableRow></TableHeader>
          <TableBody>
            <TableRow><TableCell>Projected at agreement</TableCell><TableCell className="text-right">{naira(t.projected_sale_price)}</TableCell><TableCell className="text-right font-medium">{nairaShort(p.projected_margin)}</TableCell><TableCell className="text-right">{pct(p.projected_margin_pct)}</TableCell></TableRow>
            {p.market_price !== null && p.market_margin !== null && <TableRow><TableCell>Current market {q?.simulated && <Pill tone="warn">Simulated</Pill>} {q?.is_stale && <Pill tone="warn">Stale</Pill>}</TableCell><TableCell className="text-right">{naira(p.market_price)}</TableCell><TableCell className={cn("text-right font-medium", p.market_margin < 0 && "text-destructive")}>{nairaShort(p.market_margin)}</TableCell><TableCell className="text-right">{pct(p.market_margin_pct!)}</TableCell></TableRow>}
          </TableBody>
        </Table></div>
        <p className="mt-3 text-sm text-muted-foreground">
          Calculated on {tonnes(p.margin_volume)} ({p.verified_volume === null ? "expected volume, as none is verified yet" : "verified volume"}) bought at {naira(t.procurement_price)} per tonne. Excludes logistics, processing and finance costs.
          {p.market_vs_projected_pct !== null && ` The market is ${pct(Math.abs(p.market_vs_projected_pct))} ${p.market_vs_projected_pct < 0 ? "below" : "above"} the projected sale price.`}
          {q?.is_proxy && " The available market price is for a refined product, not the ore traded here, so no market margin is calculated."}
        </p>
      </Section>
      <QuoteCard item={item} />
    </div>
  );
}

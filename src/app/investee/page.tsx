import type { Metadata } from "next";
import { AlertList } from "@/components/alert-list";
import { Empty, Figures, PageHeader, Pill, Section } from "@/components/bits";
import { VolumeRail } from "@/components/rails";
import { RecommendationList } from "@/components/recommendation-list";
import { TransactionTable } from "@/components/transaction-table";
import { requireRole } from "@/lib/auth";
import { listOpenAlerts, listOpenRecommendations, listOrganisations, listPositions, listSchedule, listTransactions } from "@/lib/data";
import { date, naira, nairaShort, today } from "@/lib/format";

export const metadata: Metadata = { title: "My business" };

export default async function InvesteeHome() {
  const viewer = await requireRole("investee");
  const [rows, alerts, recommendations, positions, schedule, orgs] = await Promise.all([
    listTransactions(), listOpenAlerts(), listOpenRecommendations(), listPositions(), listSchedule(), listOrganisations(),
  ]);
  const name = new Map(orgs.map((o) => [o.id, o.name]));
  const refOf = new Map(rows.map((t) => [t.id, t.reference]));
  const sum = (k: "outstanding" | "repaid" | "capital_deployed" | "repayment_overdue" | "milestones_completed" | "milestones_total") => rows.reduce((s, t) => s + t.performance[k], 0);
  const next = schedule.find((s) => s.due_date >= today() && (positions.find((p) => p.id === s.investment_id)?.outstanding ?? 0) > 0);
  return (
    <div className="grid gap-6">
      <div>
        <PageHeader title={viewer.organisation ?? "My business"} sub="You own these records. Prudent collects and verifies them on your behalf." />
        <Figures items={[
          { label: "Outstanding principal", value: nairaShort(sum("outstanding")), note: `${nairaShort(sum("repaid"))} of ${nairaShort(sum("capital_deployed"))} repaid` },
          { label: "Overdue repayments", value: nairaShort(sum("repayment_overdue")), tone: sum("repayment_overdue") ? "bad" : undefined },
          { label: "Next repayment date", value: next ? date(next.due_date) : "None due", note: next ? `${naira(next.amount)} scheduled` : undefined },
          { label: "Milestones completed", value: `${sum("milestones_completed")} of ${sum("milestones_total")}` },
        ]} />
      </div>
      <Section title="Transactions"><TransactionTable rows={rows} role="investee" /></Section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Verified volume against plan">
          {rows.length ? <div className="grid gap-6">{rows.map((t) => <div key={t.id}><p className="mb-1 text-sm font-medium">{t.title}</p><VolumeRail p={t.performance} threshold={t.deviation_threshold_pct} /></div>)}</div> : <Empty>No transactions yet.</Empty>}
        </Section>
        <Section title="Who has access to your records">
          <ul className="divide-y text-sm">
            {positions.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                <div><p className="font-medium">{name.get(p.investor_id)}</p><p className="text-muted-foreground">{refOf.get(p.transaction_id)}, under {p.agreement_ref} until {date(p.obligations_end)}</p></div>
                <Pill tone={p.access_ended_at ? "neutral" : "good"}>{p.access_ended_at ? `Ended ${date(p.access_ended_at)}` : "Has access"}</Pill>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">Access is a condition of each investment agreement. It cannot be withdrawn while obligations remain in effect.</p>
        </Section>
        <Section title="Identified risks"><AlertList alerts={alerts} transactions={rows} role="investee" /></Section>
        <Section title="Recommendations from Prudent"><RecommendationList items={recommendations} transactions={rows} role="investee" /></Section>
      </div>
    </div>
  );
}

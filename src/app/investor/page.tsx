import type { Metadata } from "next";
import { AlertList } from "@/components/alert-list";
import { Figures, PageHeader, Section } from "@/components/bits";
import { ExposureRail } from "@/components/rails";
import { RecommendationList } from "@/components/recommendation-list";
import { TransactionTable } from "@/components/transaction-table";
import { requireRole } from "@/lib/auth";
import { listOpenAlerts, listOpenRecommendations, listTransactions } from "@/lib/data";
import { nairaShort, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Portfolio" };

export default async function InvestorHome() {
  const viewer = await requireRole("investor");
  const [rows, alerts, recommendations] = await Promise.all([listTransactions(), listOpenAlerts(), listOpenRecommendations()]);
  const sum = (k: "capital_deployed" | "repaid" | "outstanding" | "repayment_overdue") => rows.reduce((s, t) => s + t.performance[k], 0);
  const outstanding = sum("outstanding");
  const atRisk = rows.filter((t) => t.performance.open_alerts > 0).reduce((s, t) => s + t.performance.outstanding, 0);
  const byCommodity = Object.entries(rows.reduce<Record<string, number>>((m, t) => ({ ...m, [t.commodity.name]: (m[t.commodity.name] ?? 0) + t.performance.outstanding }), {}))
    .sort((a, b) => b[1] - a[1]);
  return (
    <div className="grid gap-6">
      <div>
        <PageHeader title={`${viewer.organisation} portfolio`} sub="Based only on records Prudent has verified and published." />
        <Figures items={[
          { label: "Outstanding exposure", value: nairaShort(outstanding), note: `${rows.length} transaction${rows.length === 1 ? "" : "s"}` },
          { label: "Capital deployed", value: nairaShort(sum("capital_deployed")) },
          { label: "Principal repaid", value: nairaShort(sum("repaid")), note: sum("repayment_overdue") ? `${nairaShort(sum("repayment_overdue"))} overdue` : "Nothing overdue" },
          { label: "Exposure with open alerts", value: nairaShort(atRisk), note: outstanding ? `${pct((atRisk / outstanding) * 100)} of outstanding` : undefined, tone: atRisk ? "bad" : undefined },
        ]} />
      </div>
      <Section title="Transactions"><TransactionTable rows={rows} role="investor" /></Section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Open risk alerts"><AlertList alerts={alerts} transactions={rows} role="investor" /></Section>
        <div className="grid gap-6">
          <Section title="Exposure by commodity">
            <ExposureRail deployed={sum("capital_deployed")} repaid={sum("repaid")} outstanding={outstanding} />
            <ul className="mt-5 grid gap-2 text-sm">
              {byCommodity.map(([name, value]) => (
                <li key={name} className="flex justify-between border-b pb-2"><span>{name}</span><span className="font-medium">{nairaShort(value)}{outstanding > 0 && <span className="ml-2 font-normal text-muted-foreground">{pct(Math.round((value / outstanding) * 100))}</span>}</span></li>
              ))}
            </ul>
          </Section>
          <Section title="Recommendations from Prudent"><RecommendationList items={recommendations} transactions={rows} role="investor" /></Section>
        </div>
      </div>
    </div>
  );
}

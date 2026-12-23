import type { Metadata } from "next";
import Link from "next/link";
import { AlertList } from "@/components/alert-list";
import { AuditList } from "@/components/audit-list";
import { Empty, Figures, PageHeader, Pill, Section, statusTone } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { listAudit, listOpenAlerts, listPendingReports, listTransactions } from "@/lib/data";
import { label, nairaShort } from "@/lib/format";

export const metadata: Metadata = { title: "Overview" };

export default async function PrudentHome() {
  await requireRole("prudent");
  const [rows, alerts, reports, audit] = await Promise.all([listTransactions(), listOpenAlerts(), listPendingReports(), listAudit()]);
  const byId = new Map(rows.map((t) => [t.id, t]));
  const outstanding = rows.reduce((s, t) => s + t.performance.outstanding, 0);
  return (
    <div className="grid gap-6">
      <div>
        <PageHeader title="Monitoring overview"><Button asChild><Link href="/prudent/transactions/new">New transaction</Link></Button></PageHeader>
        <Figures items={[
          { label: "Active transactions", value: String(rows.filter((t) => t.status === "active").length) },
          { label: "Outstanding under monitoring", value: nairaShort(outstanding) },
          { label: "Open alerts", value: String(alerts.length), note: `${alerts.filter((a) => a.severity === "high").length} high severity`, tone: alerts.length ? "bad" : undefined },
          { label: "Reports awaiting publication", value: String(reports.length) },
        ]} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Open risk alerts"><AlertList alerts={alerts} transactions={rows} role="prudent" /></Section>
        <Section title="Reports to finish">
          {reports.length ? (
            <ul className="divide-y">{reports.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div><Link className="font-medium underline-offset-4 hover:underline" href={`/prudent/transactions/${r.transaction_id}/reports/${r.id}`}>{r.title}</Link><p className="text-sm text-muted-foreground">{byId.get(r.transaction_id)?.investee.name}, version {r.version}</p></div>
                <Pill tone={statusTone(r.status)}>{label(r.status)}</Pill>
              </li>
            ))}</ul>
          ) : <Empty>Every report has been published.</Empty>}
        </Section>
      </div>
      <Section title="Recent activity"><AuditList events={audit} /></Section>
    </div>
  );
}

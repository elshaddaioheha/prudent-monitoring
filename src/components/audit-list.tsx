import { Empty } from "@/components/bits";
import { dateTime, label } from "@/lib/format";
import type { AuditEvent } from "@/lib/types";

const NOUN: Record<string, string> = { organisations: "client profile", transactions: "transaction", investments: "investment", repayments: "repayment", milestones: "milestone", volume_targets: "volume target", monitoring_reports: "report", evidence: "evidence", alerts: "alert", recommendations: "recommendation" };
const HIDE = /(_id|_by|_at|^id)$/;

function sentence(e: AuditEvent) {
  const noun = NOUN[e.entity] ?? e.entity, c = e.changes as Record<string, { to?: unknown } & string>;
  if (e.action === "update" && c.status) return `${noun} moved to ${label(String(c.status.to)).toLowerCase()}`;
  if (e.action === "update" && c.superseded_by) return "report replaced by its amendment";
  if (e.action === "insert" && e.entity === "alerts" && String(c.rule) !== "manual") return `triggered an automatic alert: ${String(c.title)}`;
  if (e.action === "insert") return `${noun} ${e.entity === "alerts" ? "raised" : "added"}: ${String(c.title ?? c.name ?? c.file_name ?? c.payment_ref ?? c.agreement_ref ?? (c.volume ? `${String(c.volume)} t by ${String(c.due_date)}` : ""))}`;
  return `${noun} ${e.action === "delete" ? "removed" : "changed"}`;
}

export function AuditList({ events }: { events: AuditEvent[] }) {
  if (!events.length) return <Empty>No activity recorded yet.</Empty>;
  return (
    <ol className="divide-y text-sm">
      {events.map((e) => {
        const edits = e.action === "update" ? Object.entries(e.changes as Record<string, { from: unknown; to: unknown }>).filter(([k]) => !HIDE.test(k) && k !== "status") : [];
        return (
          <li key={e.id} className="grid gap-x-4 py-2.5 first:pt-0 sm:grid-cols-[10.5rem_1fr]">
            <time className="text-muted-foreground" dateTime={e.at}>{dateTime(e.at)}</time>
            <div className="min-w-0"><p><span className="font-medium">{e.actor_name}</span>: {sentence(e)}</p>
              {edits.map(([k, v]) => <p key={k} className="break-words text-muted-foreground">{label(k)}: {String(v.from ?? "blank")} → {String(v.to ?? "blank")}</p>)}</div>
          </li>
        );
      })}
    </ol>
  );
}

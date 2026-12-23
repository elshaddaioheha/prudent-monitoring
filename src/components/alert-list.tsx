import Link from "next/link";
import { Empty, Pill, statusTone } from "@/components/bits";
import { dateTime, label } from "@/lib/format";
import type { Alert, Role, TransactionRow } from "@/lib/types";

export function AlertList({ alerts, transactions, role }: { alerts: Alert[]; transactions: TransactionRow[]; role: Role }) {
  if (!alerts.length) return <Empty>No open alerts.</Empty>;
  const byId = new Map(transactions.map((t) => [t.id, t]));
  return (
    <ul className="divide-y">
      {alerts.map((a) => (
        <li key={a.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <Link href={`/${role}/transactions/${a.transaction_id}?tab=risks`} className="font-medium underline-offset-4 hover:underline">{a.title}</Link>
            <Pill tone={statusTone(a.severity)}>{label(a.severity)}</Pill>
          </div>
          <p className="mt-1 text-sm">{a.detail}</p>
          <p className="mt-1 text-xs text-muted-foreground">{byId.get(a.transaction_id)?.investee.name}, {dateTime(a.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}

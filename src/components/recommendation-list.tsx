import Link from "next/link";
import { Empty, Pill, statusTone } from "@/components/bits";
import { date, label } from "@/lib/format";
import type { Recommendation, Role, TransactionRow } from "@/lib/types";

export function RecommendationList({ items, transactions, role }: { items: Recommendation[]; transactions: TransactionRow[]; role: Role }) {
  if (!items.length) return <Empty>No open recommendations.</Empty>;
  const byId = new Map(transactions.map((t) => [t.id, t]));
  return (
    <ul className="divide-y">
      {items.map((r) => (
        <li key={r.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <Link href={`/${role}/transactions/${r.transaction_id}?tab=risks`} className="font-medium underline-offset-4 hover:underline">{r.title}</Link>
            <Pill tone={statusTone(r.status)}>{label(r.status)}</Pill>
          </div>
          <p className="mt-1 text-sm">{r.body}</p>
          <p className="mt-1 text-xs text-muted-foreground">{byId.get(r.transaction_id)?.investee.name}. Action by {r.action_owner === role ? "you" : r.action_owner}{r.due_date && `, due ${date(r.due_date)}`}</p>
        </li>
      ))}
    </ul>
  );
}

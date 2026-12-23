import Link from "next/link";
import { Empty, Pill } from "@/components/bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { nairaShort, pct } from "@/lib/format";
import type { Role, TransactionRow } from "@/lib/types";

export function TransactionTable({ rows, role }: { rows: TransactionRow[]; role: Role }) {
  if (!rows.length) return <Empty>{role === "prudent" ? "No transactions yet. Create one to start monitoring." : "No transactions are recorded for your account yet."}</Empty>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Transaction</TableHead><TableHead>Commodity</TableHead><TableHead className="text-right">Deployed</TableHead><TableHead className="text-right">Repaid</TableHead>
          <TableHead className="text-right">Outstanding</TableHead><TableHead className="text-right">Verified volume</TableHead><TableHead>Milestones</TableHead><TableHead>Risk</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => {
          const p = t.performance;
          return (
            <TableRow key={t.id}>
              <TableCell>
                <Link href={`/${role}/transactions/${t.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{role === "investee" ? t.title : t.investee.name}</Link>
                <span className="block text-xs text-muted-foreground">{t.reference}{t.status === "completed" && ", completed"}</span>
              </TableCell>
              <TableCell>{t.commodity.name}</TableCell>
              <TableCell className="text-right">{nairaShort(p.capital_deployed)}</TableCell>
              <TableCell className="text-right">{nairaShort(p.repaid)}</TableCell>
              <TableCell className="text-right font-medium">{nairaShort(p.outstanding)}</TableCell>
              <TableCell className="text-right">{p.verified_volume === null ? "Not yet verified" : pct((p.verified_volume / p.expected_volume) * 100)}</TableCell>
              <TableCell>{p.milestones_completed} of {p.milestones_total}</TableCell>
              <TableCell>{p.open_alerts ? <Pill tone={p.high_alerts ? "bad" : "warn"}>{p.open_alerts} open</Pill> : <span className="text-muted-foreground">None open</span>}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

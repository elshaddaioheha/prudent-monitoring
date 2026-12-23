import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section } from "@/components/bits";
import { TransactionTable } from "@/components/transaction-table";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { listTransactions } from "@/lib/data";

export const metadata: Metadata = { title: "Transactions" };

export default async function Transactions() {
  await requireRole("prudent");
  return (
    <>
      <PageHeader title="Transactions"><Button asChild><Link href="/prudent/transactions/new">New transaction</Link></Button></PageHeader>
      <Section title="All transactions"><TransactionTable rows={await listTransactions()} role="prudent" /></Section>
    </>
  );
}

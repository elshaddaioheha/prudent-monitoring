import type { Metadata } from "next";
import { PageHeader } from "@/components/bits";
import { requireRole } from "@/lib/auth";
import { listCommodities, listOrganisations } from "@/lib/data";
import { today } from "@/lib/format";
import { NewTransactionForm } from "./form";

export const metadata: Metadata = { title: "New transaction" };

export default async function NewTransaction() {
  await requireRole("prudent");
  const [orgs, commodities] = await Promise.all([listOrganisations(), listCommodities()]);
  const of = (kind: string) => orgs.filter((o) => o.kind === kind).map((o): [string, string] => [o.id, o.name]);
  return (
    <>
      <PageHeader title="New transaction" sub="Recorded by Prudent on behalf of the investee, who owns the record." />
      <NewTransactionForm investees={of("investee")} investors={of("investor")} commodities={commodities.map((c) => [c.id, c.name])} today={today()} />
    </>
  );
}

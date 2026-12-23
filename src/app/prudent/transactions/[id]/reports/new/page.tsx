import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader, Section } from "@/components/bits";
import { ReportForm } from "@/components/transaction/report-form";
import { requireRole } from "@/lib/auth";
import { getTransaction } from "@/lib/data";
import { today } from "@/lib/format";

export const metadata: Metadata = { title: "New monitoring report" };

export default async function NewReport({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("prudent");
  const d = await getTransaction((await params).id);
  if (!d) notFound();
  return (
    <>
      <PageHeader title="New monitoring report" sub={`${d.transaction.investee.name}, ${d.transaction.reference}`} />
      <Section title="Findings"><ReportForm tid={d.transaction.id} milestones={d.milestones} expected={d.transaction.expected_volume} today={today()} /></Section>
    </>
  );
}

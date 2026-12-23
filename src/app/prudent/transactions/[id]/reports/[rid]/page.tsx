import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { publishReport, returnToDraft, verifyReport } from "@/app/prudent/actions";
import { PageHeader, Pill, Section, statusTone } from "@/components/bits";
import { ActionButton } from "@/components/form";
import { EvidenceList, ReportArticle } from "@/components/transaction/report-article";
import { EvidenceUpload } from "@/components/transaction/evidence-upload";
import { ReportForm } from "@/components/transaction/report-form";
import { requireRole } from "@/lib/auth";
import { getTransaction } from "@/lib/data";
import { label, today } from "@/lib/format";

export const metadata: Metadata = { title: "Monitoring report" };

export default async function EditReport({ params }: { params: Promise<{ id: string; rid: string }> }) {
  await requireRole("prudent");
  const { id, rid } = await params;
  const d = await getTransaction(id);
  const r = d?.reports.find((x) => x.id === rid);
  if (!d || !r) notFound();
  if (r.status === "published") redirect(`/prudent/transactions/${id}?tab=reports`);
  const draft = r.status === "draft";
  return (
    <>
      <PageHeader title={r.title} sub={<><Link href={`/prudent/transactions/${id}?tab=reports`} className="underline underline-offset-4">{d.transaction.investee.name}, {d.transaction.reference}</Link> <Pill tone={statusTone(r.status)}>{label(r.status)}, version {r.version}</Pill></>}>
        {draft ? <ActionButton action={verifyReport.bind(null, rid)}>Verify report</ActionButton> : (
          <><ActionButton variant="outline" action={returnToDraft.bind(null, rid)}>Return to draft</ActionButton><ActionButton action={publishReport.bind(null, id, rid)}>Publish report</ActionButton></>
        )}
      </PageHeader>
      <p className="mb-6 max-w-prose text-sm text-muted-foreground">
        {draft ? "Only Prudent can see this draft, and it does not affect any figures. Save your edits before verifying." : "Verified and locked. Publishing shares it with the investor and investee, updates verified figures and checks the risk rules."}
        {r.amendment_reason && ` This replaces version ${r.version - 1} once published. Reason: ${r.amendment_reason}`}
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Findings">
          {draft ? <ReportForm key={r.id} tid={id} report={r} milestones={d.milestones} expected={d.transaction.expected_volume} today={today()} /> : <ReportArticle r={r} d={d} />}
        </Section>
        <Section title="Supporting evidence">
          <EvidenceList items={r.evidence} removable={draft} />
          {draft && <EvidenceUpload reportId={r.id} />}
        </Section>
      </div>
    </>
  );
}

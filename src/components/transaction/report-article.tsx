import { FileText } from "lucide-react";
import { removeEvidence } from "@/app/prudent/actions";
import { Empty } from "@/components/bits";
import { ActionButton } from "@/components/form";
import type { TransactionDetail } from "@/lib/data";
import { date, dateTime, fileSize, label, tonnes } from "@/lib/format";
import type { Evidence, Report } from "@/lib/types";

export function EvidenceList({ items, removable }: { items: Evidence[]; removable?: boolean }) {
  if (!items.length) return <Empty>{removable ? "No evidence attached yet." : "No evidence was attached to this report."}</Empty>;
  return (
    <ul className="grid gap-2">
      {items.map((e) => (
        <li key={e.id} className="flex items-center justify-between gap-3 text-sm">
          <a href={`/evidence/${e.id}`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline">
            <FileText className="size-4 shrink-0" aria-hidden /><span className="truncate">{e.file_name}</span>
          </a>
          <span className="flex shrink-0 items-center gap-2 text-muted-foreground">{label(e.kind)}, {fileSize(e.size_bytes)}
            {removable && <ActionButton size="sm" variant="ghost" action={removeEvidence.bind(null, e.id)} aria-label={`Remove ${e.file_name}`}>Remove</ActionButton>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ReportArticle({ r, d }: { r: Report; d: TransactionDetail }) {
  const who = (id: string | null) => (id && d.staffName[id]) || "Prudent";
  const confirmed = d.milestones.filter((m) => r.report_milestones.some((x) => x.milestone_id === m.id));
  return (
    <div className="grid gap-4 text-sm">
      <p className="text-muted-foreground">Monitored {date(r.monitoring_date)}{r.verified_volume !== null && `. ${tonnes(r.verified_volume)} procured to date`}</p>
      <p className="max-w-prose leading-relaxed whitespace-pre-line">{r.findings}</p>
      {r.observations && <p className="max-w-prose leading-relaxed whitespace-pre-line"><span className="font-medium">Observations: </span>{r.observations}</p>}
      {confirmed.length > 0 && <p><span className="font-medium">Milestones confirmed: </span>{confirmed.map((m) => m.title).join("; ")}</p>}
      <ol className="grid gap-1 border-l-2 pl-3 text-muted-foreground">
        <li>Created by {who(r.created_by)}, {dateTime(r.created_at)}{r.amendment_reason && `, to amend version ${r.version - 1}: ${r.amendment_reason}`}</li>
        {r.verified_at && <li>Verified by {who(r.verified_by)}, {dateTime(r.verified_at)}{r.verified_by === r.created_by && " (same person as author)"}</li>}
        {r.published_at && <li>Published by {who(r.published_by)}, {dateTime(r.published_at)}</li>}
      </ol>
    </div>
  );
}

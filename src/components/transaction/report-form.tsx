"use client";
import { saveReport } from "@/app/prudent/actions";
import { Area, Field, useAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { date } from "@/lib/format";
import type { Milestone, Report } from "@/lib/types";

export function ReportForm({ tid, report, milestones, expected, today }: { tid: string; report?: Report; milestones: Milestone[]; expected: number; today: string }) {
  const { run, pending, failure } = useAction();
  const done = new Set(report?.report_milestones.map((m) => m.milestone_id));
  const err = failure?.fields ?? {};
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => saveReport(tid, report?.id ?? null, f)); }}>
      <Field label="Report title" name="title" required defaultValue={report?.title} placeholder="Warehouse inspection, Kano" error={err.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monitoring date" name="monitoring_date" type="date" max={today} required defaultValue={report?.monitoring_date ?? today} error={err.monitoring_date} />
        <Field label="Volume procured to date (tonnes)" name="verified_volume" type="number" min={0} defaultValue={report?.verified_volume ?? ""} hint={`Total so far, against ${expected} expected. Leave blank if not measured.`} error={err.verified_volume} />
      </div>
      <Area label="Findings" name="findings" rows={6} required defaultValue={report?.findings} error={err.findings} />
      <Area label="Other observations (optional)" name="observations" rows={3} defaultValue={report?.observations ?? ""} error={err.observations} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Milestones this visit confirms as complete</legend>
        <div className="grid gap-2">
          {milestones.map((m) => (
            <label key={m.id} className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" name="milestone_ids" value={m.id} defaultChecked={done.has(m.id)} className="mt-0.5 size-4 accent-primary" />
              <span>{m.title} <span className="text-muted-foreground">{m.completed_on ? `(already confirmed ${date(m.completed_on)})` : `(due ${date(m.due_date)})`}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {failure && <p role="alert" className="text-sm text-destructive">{failure.message}</p>}
      <div><Button type="submit" variant={report ? "outline" : "default"} disabled={pending}>{pending ? "Saving…" : report ? "Save draft" : "Create draft"}</Button></div>
    </form>
  );
}

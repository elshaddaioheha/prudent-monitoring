import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-secondary text-secondary-foreground", good: "bg-positive-soft text-primary", warn: "bg-warning-soft text-warning", bad: "bg-danger-soft text-destructive",
};
export type Tone = keyof typeof TONES;
export function Pill({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone])}>{children}</span>;
}
export const statusTone = (s: string): Tone =>
  ({ published: "good", completed: "good", done: "good", resolved: "good", verified: "warn", medium: "warn", in_progress: "warn", overdue: "bad", high: "bad", stale: "warn" } as Record<string, Tone>)[s] ?? "neutral";

export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><h1 className="text-2xl font-semibold">{title}</h1>{sub && <div className="mt-1 text-muted-foreground">{sub}</div>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
export function Section({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"><h2 className="font-semibold">{title}</h2>{action}</div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}
export function Figures({ items }: { items: { label: string; value: string; note?: string; tone?: Tone }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="bg-card px-4 py-4 sm:px-5">
          <dt className="text-sm text-muted-foreground">{i.label}</dt>
          <dd className={cn("mt-1 text-xl font-semibold sm:text-2xl", i.tone === "bad" && "text-destructive")}>{i.value}</dd>
          {i.note && <dd className="mt-0.5 text-sm text-muted-foreground">{i.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b pb-2"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
    </dl>
  );
}

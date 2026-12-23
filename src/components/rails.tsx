import { amount, date, nairaShort, pct, tonnes } from "@/lib/format";
import type { Performance } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Verified volume against plan, with the agreed tolerance drawn on the same scale. */
export function VolumeRail({ p, threshold }: { p: Performance; threshold: number }) {
  if (p.verified_volume === null) {
    return <p className="text-sm text-muted-foreground">{tonnes(p.expected_volume)} expected. No verified volume has been published yet.</p>;
  }
  const breach = (p.shortfall_pct ?? 0) > threshold;
  const planned = p.planned_volume;
  const limit = planned === null ? null : ((planned * (1 - threshold / 100)) / p.expected_volume) * 100;
  const staged = planned === null || planned < p.expected_volume;
  const filled = Math.min(100, (p.verified_volume / p.expected_volume) * 100);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p><span className="text-xl font-semibold">{amount(p.verified_volume)}</span> of {tonnes(p.expected_volume)} verified</p>
        <p className={cn("text-sm font-medium", breach ? "text-destructive" : "text-primary")}>
          {planned === null ? "First target not due yet" : (p.shortfall_pct ?? 0) > 0 ? `${pct(p.shortfall_pct!)} short` : "On or above plan"}
        </p>
      </div>
      <div className="relative mt-3 h-4 rounded-sm bg-secondary" role="img" aria-label={`${pct(filled)} of expected volume verified${limit === null ? "" : `; the alert limit is ${pct(limit)}`}`}>
        <div className={cn("h-full rounded-sm", breach ? "bg-destructive" : "bg-primary")} style={{ width: `${filled}%` }} />
        {limit !== null && <div className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${limit}%` }} />}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {planned !== null && staged && `${tonnes(planned)} was due by the last visit. `}{planned !== null && `The mark shows the alert limit: ${pct(threshold)} below ${staged ? "that target" : "plan"}.`}{p.verified_on && ` Last verified ${date(p.verified_on)}.`}
      </p>
    </div>
  );
}

export function ExposureRail({ deployed, repaid, outstanding }: { deployed: number; repaid: number; outstanding: number }) {
  const share = deployed ? (repaid / deployed) * 100 : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p><span className="text-xl font-semibold">{nairaShort(outstanding)}</span> outstanding</p>
        <p className="text-sm text-muted-foreground">{nairaShort(repaid)} of {nairaShort(deployed)} repaid</p>
      </div>
      <div className="mt-3 h-4 overflow-hidden rounded-sm bg-secondary" role="img" aria-label={`${pct(share)} of principal repaid`}>
        <div className="h-full bg-primary" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

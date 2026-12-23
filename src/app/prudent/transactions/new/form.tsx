"use client";
import { useState } from "react";
import { createTransaction } from "@/app/prudent/actions";
import { Section } from "@/components/bits";
import { Field, MoneyField, Select, useAction } from "@/components/form";
import { TargetRows } from "@/components/transaction/target-rows";
import { Button } from "@/components/ui/button";

type Options = [string, string][];
let nextKey = 2;

export function NewTransactionForm({ investees, investors, commodities, today }: { investees: Options; investors: Options; commodities: Options; today: string }) {
  const { run, pending, failure } = useAction();
  const [milestones, setMilestones] = useState([0, 1]);
  const [schedule, setSchedule] = useState([0]);
  const err = (k: string) => failure?.fields?.[k];

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const at = (name: string) => f.getAll(name).map(String);
    const pair = <A extends string>(a: A, b: string[], dates: string[]) => dates.map((due_date, i) => ({ [a]: b[i], due_date }));
    run(() => createTransaction({
      ...Object.fromEntries(f),
      milestones: pair("title", at("m_title"), at("m_date")),
      volume_targets: pair("volume", at("v_volume"), at("v_date")),
      investment: {
        investor_id: f.get("investor_id"), capital_deployed: f.get("capital_deployed"), agreement_ref: f.get("agreement_ref"), obligations_end: f.get("obligations_end"),
        schedule: pair("amount", at("s_amount"), at("s_date")),
      },
    }));
  }
  const remove = (list: number[], set: (v: number[]) => void, k: number, what: string) => (
    <Button type="button" variant="ghost" size="sm" aria-label={`Remove this ${what}`} onClick={() => set(list.filter((x) => x !== k))}>Remove</Button>
  );

  return (
    <form onSubmit={submit} className="grid gap-6">
      <Section title="Commercial activity">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reference" name="reference" required placeholder="PM-2026-004" error={err("reference")} />
          <Field label="Title" name="title" required placeholder="Sesame procurement, Kano" error={err("title")} />
          <Select label="Investee" name="investee_id" required placeholder="Choose the owner of this record" options={investees} error={err("investee_id")} />
          <Select label="Commodity" name="commodity_id" required placeholder="Choose a commodity" options={commodities} error={err("commodity_id")} />
          <div className="sm:col-span-2"><Field label="Commercial activity" name="activity" required placeholder="Buy, clean and export natural sesame" error={err("activity")} /></div>
          <Field label="Start date" name="start_date" type="date" required defaultValue={today} error={err("start_date")} />
          <Field label="End date" name="end_date" type="date" required error={err("end_date")} />
        </div>
      </Section>
      <Section title="Volume, prices and alert limits">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Expected volume (tonnes)" name="expected_volume" type="number" min={0} required error={err("expected_volume")} />
          <MoneyField label="Procurement price (₦ per tonne)" name="procurement_price" required error={err("procurement_price")} />
          <MoneyField label="Projected sale price (₦ per tonne)" name="projected_sale_price" required error={err("projected_sale_price")} />
          <Field label="Volume shortfall limit (%)" name="deviation_threshold_pct" type="number" min={0} max={100} defaultValue={10} required hint="An alert opens above this shortfall." error={err("deviation_threshold_pct")} />
          <Field label="Price fall limit (%)" name="price_threshold_pct" type="number" min={0} max={100} defaultValue={10} required hint="An alert opens if the market falls further below the projected price." error={err("price_threshold_pct")} />
        </div>
        <h3 className="mt-6 font-medium">Volume targets by date (optional)</h3>
        <p className="mt-1 mb-3 max-w-prose text-sm text-muted-foreground">Add these if buying happens in stages. Each visit is then compared with the total due by its date. Without them, it is compared with the full expected volume.</p>
        <TargetRows />
        {err("volume_targets") && <p className="mt-2 text-sm text-destructive">{err("volume_targets")}</p>}
      </Section>
      <Section title="Investor and financial obligations">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Investor" name="investor_id" required placeholder="Choose an investor" options={investors} error={err("investment.investor_id")} />
          <MoneyField label="Capital deployed (₦)" name="capital_deployed" required error={err("investment.capital_deployed")} />
          <Field label="Investment agreement reference" name="agreement_ref" required placeholder="IA-2026-004" hint="The contract that gives this investor access." error={err("investment.agreement_ref")} />
          <Field label="Obligations end" name="obligations_end" type="date" required error={err("investment.obligations_end")} />
        </div>
        <h3 className="mt-6 mb-3 font-medium">Repayment schedule</h3>
        <div className="grid gap-3">
          {schedule.map((k, i) => (
            <div key={k} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <Field label="Due date" name="s_date" type="date" required error={err(`investment.schedule.${i}.due_date`)} />
              <Field label="Principal due (₦)" name="s_amount" type="number" min={0} required error={err(`investment.schedule.${i}.amount`)} />
              {remove(schedule, setSchedule, k, "repayment")}
            </div>
          ))}
          {err("investment.schedule") && <p className="text-sm text-destructive">{err("investment.schedule")}</p>}
          <div><Button type="button" variant="outline" size="sm" onClick={() => setSchedule([...schedule, nextKey++])}>Add repayment date</Button></div>
        </div>
      </Section>
      <Section title="Expected milestones">
        <div className="grid gap-3">
          {milestones.map((k, i) => (
            <div key={k} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
              <Field label="Milestone" name="m_title" required error={err(`milestones.${i}.title`)} />
              <Field label="Due date" name="m_date" type="date" required error={err(`milestones.${i}.due_date`)} />
              {remove(milestones, setMilestones, k, "milestone")}
            </div>
          ))}
          {err("milestones") && <p className="text-sm text-destructive">{err("milestones")}</p>}
          <div><Button type="button" variant="outline" size="sm" onClick={() => setMilestones([...milestones, nextKey++])}>Add milestone</Button></div>
        </div>
      </Section>
      {failure && <p role="alert" className="text-sm text-destructive">{failure.message}</p>}
      <div><Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create transaction"}</Button></div>
    </form>
  );
}

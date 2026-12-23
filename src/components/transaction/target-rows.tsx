"use client";
import { useState } from "react";
import { Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import type { VolumeTarget } from "@/lib/types";

/** Date and cumulative volume pairs, submitted as repeated v_date and v_volume fields. */
export function TargetRows({ initial = [] }: { initial?: VolumeTarget[] }) {
  const [rows, setRows] = useState(initial.map((t, key) => ({ key, date: t.due_date, volume: String(t.volume) })));
  const [next, setNext] = useState(initial.length);
  return (
    <div className="grid gap-3">
      {rows.map((r) => (
        <div key={r.key} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Target date" name="v_date" type="date" required defaultValue={r.date} />
          <Field label="Total by then (tonnes)" name="v_volume" type="number" min={0} required defaultValue={r.volume} />
          <Button type="button" variant="ghost" size="sm" aria-label="Remove this volume target" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</Button>
        </div>
      ))}
      <div><Button type="button" variant="outline" size="sm" onClick={() => { setRows([...rows, { key: next, date: "", volume: "" }]); setNext(next + 1); }}>Add volume target</Button></div>
    </div>
  );
}

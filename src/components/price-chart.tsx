"use client";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { amount, date } from "@/lib/format";

const tick = (d: string, short: boolean) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC", ...(short ? { day: "numeric" } : { year: "2-digit" }) }).format(new Date(d));

export function PriceChart({ data, unit }: { data: { date: string; price: number }[]; unit: string }) {
  const short = new Date(data[data.length - 1].date).getTime() - new Date(data[0].date).getTime() < 366 * 86_400_000;
  return (
    <div className="h-52" role="img" aria-label={`Price history in ${unit}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tickFormatter={(d: string) => tick(d, short)} minTickGap={40} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
          <YAxis domain={["auto", "auto"]} width={72} tickFormatter={(v: number) => amount(v)} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
          <Tooltip labelFormatter={(v) => date(String(v))} formatter={(v) => [`${amount(Number(v))} ${unit}`, "Price"]} />
          <Area dataKey="price" stroke="var(--primary)" strokeWidth={2} fill="var(--positive-soft)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

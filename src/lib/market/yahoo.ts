import { z } from "zod";
import { get } from "./http";
import type { RawQuote } from "./types";

const schema = z.object({
  chart: z.object({
    result: z.array(z.object({
      meta: z.object({ regularMarketPrice: z.number().positive().optional(), regularMarketTime: z.number().optional() }),
      timestamp: z.array(z.number()).optional(),
      indicators: z.object({ quote: z.array(z.object({ close: z.array(z.number().nullable()).optional() })) }),
    })).min(1),
  }),
});

export function parseYahoo(json: unknown): RawQuote[] {
  const r = schema.parse(json).chart.result[0];
  const closes = r.indicators.quote[0]?.close ?? [];
  // One quote per day, keyed on the calendar date, so refreshing twice updates instead of adding.
  const byDay = new Map<string, number>();
  const add = (seconds: number, price: number | null | undefined) => {
    if (price && price > 0) byDay.set(new Date(seconds * 1000).toISOString().slice(0, 10), price);
  };
  (r.timestamp ?? []).forEach((t, i) => add(t, closes[i]));
  if (r.meta.regularMarketTime) add(r.meta.regularMarketTime, r.meta.regularMarketPrice);
  if (!byDay.size) throw new Error("No trades returned");
  return [...byDay].sort().map(([day, price]) => ({ price, asOf: new Date(day) }));
}

export async function fetchYahoo(symbol: string): Promise<RawQuote[]> {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=3mo&interval=1d`;
  const res = await get(`https://query1.finance.yahoo.com${path}`).catch(() => get(`https://query2.finance.yahoo.com${path}`));
  return parseYahoo(await res.json());
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { get } from "./http";
import { SOURCES } from "./sources";
import { toNairaPerTonne } from "./units";

const FX = "Exchange rate (USD to NGN)";
const fxSchema = z.object({ rates: z.object({ NGN: z.number().positive() }) });

async function currentRate(db: SupabaseClient): Promise<{ rate: number; error?: string }> {
  try {
    const json = await (await get("https://open.er-api.com/v6/latest/USD")).json();
    return { rate: fxSchema.parse(json).rates.NGN };
  } catch (e) {
    // Reuse the last saved rate; the failure still shows in the source list.
    const { data } = await db.from("price_quotes").select("fx_rate").eq("currency", "USD").order("fetched_at", { ascending: false }).limit(1).maybeSingle();
    if (!data) throw new Error("No exchange rate available");
    return { rate: Number(data.fx_rate), error: message(e) };
  }
}
const message = (e: unknown) => (e instanceof z.ZodError ? "Unexpected response format" : e instanceof Error ? e.message : "Unknown error").slice(0, 200);

export type RefreshOutcome = { source: string; ok: boolean; error?: string };

/** Fetches every source independently: one failing never blocks the others or removes saved quotes. */
export async function refreshPrices(db: SupabaseClient): Promise<RefreshOutcome[]> {
  const { data: commodities, error } = await db.from("commodities").select("id, slug");
  if (error) throw new Error(`Could not load commodities: ${error.message}`);
  const idOf = new Map(commodities.map((c) => [c.slug as string, c.id as string]));
  const fx = await currentRate(db).catch((e) => ({ rate: null, error: message(e) }));

  const outcomes = await Promise.all(SOURCES.map(async (s): Promise<RefreshOutcome> => {
    try {
      if (s.currency === "USD" && !fx.rate) throw new Error("No exchange rate available");
      const rate = s.currency === "USD" ? fx.rate! : 1;
      const now = new Date().toISOString();
      const quotes = (await s.fetchQuotes()).map((q) => ({
        commodity_id: idOf.get(s.commodity), source: s.name, source_url: s.url, instrument: s.instrument, price: q.price, currency: s.currency,
        unit: s.unit, fx_rate: rate, price_ngn_tonne: Math.round(toNairaPerTonne(q.price, s.unit, rate) * 100) / 100, as_of: q.asOf.toISOString(),
        fetched_at: now, max_age_days: s.maxAgeDays, priority: s.priority, is_proxy: s.isProxy ?? false, simulated: s.simulated ?? false,
      }));
      const { error: saveError } = await db.from("price_quotes").upsert(quotes, { onConflict: "commodity_id,source,as_of" });
      if (saveError) throw new Error(saveError.message);
      return { source: s.name, ok: true };
    } catch (e) {
      return { source: s.name, ok: false, error: message(e) };
    }
  }));
  outcomes.push({ source: FX, ok: !fx.error, error: fx.error });

  const at = new Date().toISOString();
  for (const o of outcomes) {
    await db.from("price_source_status").upsert({ source: o.source, last_attempt_at: at, last_error: o.error ?? null, ...(o.ok ? { last_success_at: at } : {}) });
  }
  const { error: riskError } = await db.rpc("evaluate_all_risks");
  if (riskError) throw new Error(`Prices saved, but risks were not re-evaluated: ${riskError.message}`);
  return outcomes;
}

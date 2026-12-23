import { recordManualPrice, refreshMarket } from "@/app/prudent/actions";
import { Empty, PageHeader, Pill, Section } from "@/components/bits";
import { ActionButton, Field, FormDialog, MoneyField, Select } from "@/components/form";
import { PriceChart } from "@/components/price-chart";
import { requireRole } from "@/lib/auth";
import { getMarket, listCommodities, listTransactions, type MarketItem } from "@/lib/data";
import { amount, date, dateTime, naira, pct, today } from "@/lib/format";
import type { Quote, Role } from "@/lib/types";

const isStale = (q: Quote, now: number) => now - new Date(q.as_of).getTime() > q.max_age_days * 86_400_000;

function Flags({ q, stale }: { q: Quote; stale: boolean }) {
  return <>{q.simulated && <Pill tone="warn">Simulated</Pill>}{q.is_proxy && <Pill>Proxy price</Pill>}{stale ? <Pill tone="warn">Stale</Pill> : !q.simulated && <Pill tone="good">Current</Pill>}</>;
}

export function QuoteCard({ item: { commodity, latest: q, history } }: { item: MarketItem }) {
  if (!q) return <Section title={commodity.name} action={<Pill tone="warn">Unavailable</Pill>}><Empty>No price has been retrieved for {commodity.name.toLowerCase()} yet. It will appear after the next successful refresh.</Empty></Section>;
  const now = new Date().getTime();
  const series = history.filter((h) => h.source === q.source);
  const others = Object.values(Object.fromEntries(history.filter((h) => h.source !== q.source).map((h) => [h.source, h])));
  const first = series[0];
  return (
    <Section title={commodity.name} action={<div className="flex gap-1.5"><Flags q={q} stale={!!q.is_stale} /></div>}>
      <p className="text-2xl font-semibold">{naira(q.price_ngn_tonne)} <span className="text-base font-normal text-muted-foreground">per tonne</span></p>
      {q.currency !== "NGN" && <p className="mt-1 text-sm">Quoted at {amount(q.price)} {q.unit}, converted at ₦{amount(q.fx_rate)} to the US dollar.</p>}
      <p className="mt-1 text-sm text-muted-foreground">
        {q.instrument}. Source: {q.source_url ? <a className="underline underline-offset-4" href={q.source_url} target="_blank" rel="noreferrer">{q.source}</a> : q.source}. Price dated {date(q.as_of)}, retrieved {dateTime(q.fetched_at)}.
      </p>
      {q.is_stale && <p className="mt-2 text-sm text-warning">This price is older than expected for its source, so treat it as indicative. It cannot trigger alerts.</p>}
      {q.is_proxy && <p className="mt-2 text-sm">Lithium ore has no open price feed. This refined-product price shows market direction only, not the value of the ore.</p>}
      {series.length >= 3 && (
        <figure className="mt-5">
          <PriceChart data={series.map((h) => ({ date: h.as_of, price: h.price }))} unit={q.unit} />
          <figcaption className="mt-1 text-sm text-muted-foreground">{q.unit}, {date(first.as_of)} to {date(q.as_of)}. {pct(Math.abs(((q.price - first.price) / first.price) * 100))} {q.price < first.price ? "lower" : "higher"} over the period.{q.simulated && " Simulated data."}</figcaption>
        </figure>
      )}
      {others.length > 0 && (
        <div className="mt-5 border-t pt-4"><h3 className="mb-2 text-sm font-medium">Other sources</h3>
          <ul className="grid gap-2 text-sm">{others.map((o) => (
            <li key={o.source} className="flex flex-wrap items-center justify-between gap-2"><span>{o.source} <span className="text-muted-foreground">({amount(o.price)} {o.unit}, {date(o.as_of)})</span></span><span className="flex items-center gap-1.5 font-medium">{naira(o.price_ngn_tonne)}/t <Flags q={o} stale={isStale(o, now)} /></span></li>
          ))}</ul>
        </div>
      )}
    </Section>
  );
}

export async function MarketPage({ role }: { role: Role }) {
  await requireRole(role);
  const staff = role === "prudent";
  const all = await listCommodities();
  const ids = staff ? all.map((c) => c.id) : [...new Set((await listTransactions()).map((t) => t.commodity_id))];
  const { items, sources } = await getMarket(ids);
  return (
    <>
      <PageHeader title="Market prices" sub={staff ? "Refreshed every morning. Saved prices stay in place if a source fails." : "Prices for the commodities in your transactions."}>
        {staff && <>
          <FormDialog trigger="Enter a quote" title="Enter a market quote" description="For a price confirmed by a dealer or exchange." submit="Save quote" action={recordManualPrice}>
            <Select label="Commodity" name="commodity" required placeholder="Choose a commodity" options={all.map((c) => [c.id, c.name])} />
            <MoneyField label="Price (₦ per tonne)" name="price" required /><Field label="Source" name="source" required placeholder="Kano dealer, by phone" /><Field label="Quote date" name="as_of" type="date" max={today()} defaultValue={today()} required />
          </FormDialog>
          <ActionButton size="sm" action={refreshMarket}>Refresh prices</ActionButton>
        </>}
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-2">{items.map((i) => <QuoteCard key={i.commodity.id} item={i} />)}</div>
      {!items.length && <Empty>Prices appear once you have a transaction.</Empty>}
      {staff && (
        <Section title="Source status" className="mt-6">
          {sources.length ? <ul className="divide-y text-sm">{sources.map((s) => (
            <li key={s.source} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"><div><p className="font-medium">{s.source}</p><p className="text-muted-foreground">{s.last_success_at ? `Last succeeded ${dateTime(s.last_success_at)}` : "Has not succeeded yet"}{s.last_error && `. Last error: ${s.last_error}`}</p></div><Pill tone={s.last_error ? "bad" : "good"}>{s.last_error ? "Failed" : "Working"}</Pill></li>
          ))}</ul> : <Empty>No refresh has run yet.</Empty>}
        </Section>
      )}
      <p className="mt-6 text-sm text-muted-foreground">Exchange rates by <a className="underline underline-offset-4" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
    </>
  );
}

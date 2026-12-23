import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Alert, AuditEvent, Commodity, Milestone, Organisation, Performance, Position, Quote, Recommendation, Repayment, Report, ScheduleItem, SourceStatus, Transaction, TransactionRow, VolumeTarget } from "@/lib/types";

// No role filters here on purpose: row-level security decides what comes back.

function rows<T>(what: string, { data, error }: { data: unknown; error: { message: string } | null }): T[] {
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
  return (data ?? []) as T[];
}

const TRANSACTION = "*, investee:organisations!investee_id(name), commodity:commodities(name, slug)";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function listTransactions(): Promise<TransactionRow[]> {
  const db = await createClient();
  const [t, p] = await Promise.all([
    db.from("transactions").select(TRANSACTION).order("created_at", { ascending: false }),
    db.from("transaction_performance").select("*"),
  ]);
  const perf = new Map(rows<Performance>("performance", p).map((x) => [x.transaction_id, x]));
  return rows<Transaction>("transactions", t).filter((x) => perf.has(x.id)).map((x) => ({ ...x, performance: perf.get(x.id)! }));
}

export async function getTransaction(id: string) {
  if (!UUID.test(id)) return null;
  const db = await createClient();
  const own = <T,>(what: string, table: string, order: string, ascending = true) =>
    db.from(table).select("*").eq("transaction_id", id).order(order, { ascending }).then((r) => rows<T>(what, r));
  const [t, p, positions, milestones, reports, alerts, recommendations, targets, orgs] = await Promise.all([
    db.from("transactions").select(TRANSACTION).eq("id", id).then((r) => rows<Transaction>("transaction", r)[0]),
    db.from("transaction_performance").select("*").eq("transaction_id", id).then((r) => rows<Performance>("performance", r)[0]),
    own<Position>("investments", "investment_positions", "obligations_end"),
    own<Milestone>("milestones", "milestone_status", "due_date"),
    db.from("monitoring_reports").select("*, evidence(id, kind, file_name, size_bytes, uploaded_at), report_milestones(milestone_id)")
      .eq("transaction_id", id).order("created_at", { ascending: false }).then((r) => rows<Report>("reports", r)),
    own<Alert>("alerts", "alerts", "created_at", false),
    own<Recommendation>("recommendations", "recommendations", "created_at", false),
    own<VolumeTarget>("volume targets", "volume_targets", "due_date"),
    listOrganisations(),
  ]);
  if (!t || !p) return null;
  const ids = positions.map((x) => x.id);
  const [schedule, repayments, staff] = await Promise.all([
    db.from("repayment_schedule").select("*").in("investment_id", ids).order("due_date").then((r) => rows<ScheduleItem>("schedule", r)),
    db.from("repayments").select("*").in("investment_id", ids).order("paid_on", { ascending: false }).then((r) => rows<Repayment>("repayments", r)),
    db.from("profiles").select("id, full_name").eq("role", "prudent").then((r) => rows<{ id: string; full_name: string }>("staff", r)),
  ]);
  return {
    transaction: { ...t, performance: p } as TransactionRow, positions, milestones, reports, alerts, recommendations, targets, schedule, repayments,
    orgName: Object.fromEntries(orgs.map((o) => [o.id, o.name])) as Record<string, string>,
    staffName: Object.fromEntries(staff.map((s) => [s.id, s.full_name])) as Record<string, string>,
  };
}
export type TransactionDetail = NonNullable<Awaited<ReturnType<typeof getTransaction>>>;

export async function listOrganisations() {
  const db = await createClient();
  return rows<Organisation>("organisations", await db.from("organisations").select("*").order("name"));
}
export async function listCommodities() {
  const db = await createClient();
  return rows<Commodity>("commodities", await db.from("commodities").select("*").order("name"));
}
export async function listPositions() {
  const db = await createClient();
  return rows<Position>("investments", await db.from("investment_positions").select("*"));
}
export async function listOpenAlerts() {
  const db = await createClient();
  return rows<Alert>("alerts", await db.from("alerts").select("*").eq("status", "open").order("created_at", { ascending: false }));
}
export async function listOpenRecommendations() {
  const db = await createClient();
  return rows<Recommendation>("recommendations", await db.from("recommendations").select("*").neq("status", "done").order("created_at", { ascending: false }));
}
export async function listPendingReports() {
  const db = await createClient();
  return rows<Report>("reports", await db.from("monitoring_reports").select("*").neq("status", "published").order("created_at", { ascending: false }));
}
export async function listSchedule() {
  const db = await createClient();
  return rows<ScheduleItem>("schedule", await db.from("repayment_schedule").select("*").order("due_date"));
}
export async function listAudit(transactionId?: string) {
  const db = await createClient();
  let q = db.from("audit_events").select("*").order("at", { ascending: false }).order("id", { ascending: false }).limit(transactionId ? 200 : 12);
  if (transactionId) q = q.eq("transaction_id", transactionId);
  return rows<AuditEvent>("history", await q);
}
export async function getMarket(commodityIds: string[]) {
  const db = await createClient();
  const [latest, history, sources, commodities] = await Promise.all([
    db.from("latest_prices").select("*").in("commodity_id", commodityIds).then((r) => rows<Quote>("prices", r)),
    db.from("price_quotes").select("*").in("commodity_id", commodityIds).order("as_of", { ascending: false }).limit(1000).then((r) => rows<Quote>("price history", r)),
    db.from("price_source_status").select("*").order("source").then((r) => rows<SourceStatus>("price sources", r)),
    listCommodities(),
  ]);
  return {
    sources,
    items: commodities.filter((c) => commodityIds.includes(c.id)).map((commodity) => ({
      commodity,
      latest: latest.find((q) => q.commodity_id === commodity.id) ?? null,
      history: history.filter((q) => q.commodity_id === commodity.id).reverse(),
    })),
  };
}
export type MarketItem = Awaited<ReturnType<typeof getMarket>>["items"][number];

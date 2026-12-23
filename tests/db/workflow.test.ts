import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { today } from "@/lib/format";
import { as, createTestDb } from "./harness";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const staff = id(1), investorA = id(2), investorB = id(3), alpha = id(4), meridian = id(5);
const orgA = id(12), orgB = id(13), orgAlpha = id(14), orgMeridian = id(15), orgHorizon = id(16);

let db: PGlite;
const tx: Record<string, string> = {};
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const one = async <T = Record<string, unknown>>(uid: string, sql: string, p: unknown[] = []) => (await as<T>(db, uid, sql, p))[0];

async function createTransaction(ref: string, investee: string, investor: string, commodity: string, capital: number) {
  const [{ id: commodityId }] = (await db.query<{ id: string }>("select id from commodities where slug=$1", [commodity])).rows;
  const payload = {
    reference: ref, title: `${ref} trade`, investee_id: investee, commodity_id: commodityId, activity: "Procurement",
    start_date: day(-60), end_date: day(60), expected_volume: 100, procurement_price: 1_000_000, projected_sale_price: 1_300_000,
    deviation_threshold_pct: 10, price_threshold_pct: 10,
    investment: { investor_id: investor, capital_deployed: capital, agreement_ref: `AG-${ref}`, obligations_end: day(90), schedule: [{ due_date: day(30), amount: capital }] },
    milestones: [{ title: "Procurement complete", due_date: day(10) }],
  };
  const row = await one<{ create_transaction: string }>(staff, "select create_transaction($1::jsonb)", [JSON.stringify(payload)]);
  tx[ref] = row.create_transaction;
  return row.create_transaction;
}

const report = (volume: number) => JSON.stringify({
  title: "Warehouse inspection", monitoring_date: day(0), findings: "Counted and weighed bags in store.", verified_volume: volume, milestone_ids: [],
});
const perf = (uid: string, t: string) => one<Record<string, string | null>>(uid, "select * from transaction_performance where transaction_id=$1", [t]);

beforeAll(async () => {
  db = await createTestDb();
  await db.query(`insert into auth.users select unnest($1::uuid[])`, [[staff, investorA, investorB, alpha, meridian]]);
  await db.exec(`
    insert into organisations (id, kind, name) values
      ('${orgA}','investor','Investor A'),('${orgB}','investor','Investor B'),
      ('${orgAlpha}','investee','Alpha Commodities'),('${orgMeridian}','investee','Meridian Minerals'),('${orgHorizon}','investee','Horizon Trading');
    insert into profiles (id, full_name, role, organisation_id) values
      ('${staff}','Staff','prudent',null),('${investorA}','A','investor','${orgA}'),('${investorB}','B','investor','${orgB}'),
      ('${alpha}','Alpha','investee','${orgAlpha}'),('${meridian}','Meridian','investee','${orgMeridian}');`);
  await createTransaction("ALPHA", orgAlpha, orgA, "sesame", 100e6);
  await createTransaction("HORIZON", orgHorizon, orgA, "soybeans", 50e6);
  await createTransaction("MERIDIAN", orgMeridian, orgB, "lithium", 60e6);
  for (const [ref, amount] of [["ALPHA", 20e6], ["MERIDIAN", 10e6]] as const) {
    const inv = await one<{ id: string }>(staff, "select id from investments where transaction_id=$1", [tx[ref]]);
    await as(db, staff, "select record_repayment($1,$2,current_date,'R1')", [inv.id, amount]);
  }
}, 60_000);

describe("exposure", () => {
  const exposure = async (uid: string) => Number((await one<{ s: string }>(uid, "select sum(outstanding) s from investment_positions")).s);
  it("matches the brief for each investor", async () => {
    expect(await exposure(investorA)).toBe(130e6);
    expect(await exposure(investorB)).toBe(50e6);
  });
  it("rejects a repayment above the balance", async () => {
    const inv = await one<{ id: string }>(staff, "select id from investments where transaction_id=$1", [tx.MERIDIAN]);
    await expect(as(db, staff, "select record_repayment($1,50000001,current_date,'BAD')", [inv.id])).rejects.toThrow(/exceeds the outstanding/);
  });
});

describe("report lifecycle and alerts", () => {
  let rid: string;
  it("keeps drafts and verified reports out of metrics and out of sight", async () => {
    rid = (await one<{ save_report: string }>(staff, "select save_report(null,$1,$2::jsonb)", [tx.ALPHA, report(80)])).save_report;
    await as(db, staff, "insert into evidence (report_id,kind,file_name,storage_path,mime_type,size_bytes) values ($1,'document','a.pdf','p/a.pdf','application/pdf',10)", [rid]);
    await db.query("insert into storage.objects (bucket_id,name) values ('evidence','p/a.pdf')");
    await expect(as(db, staff, "select publish_report($1)", [rid])).rejects.toThrow(/must be verified/);
    await as(db, staff, "select verify_report($1)", [rid]);
    expect((await perf(staff, tx.ALPHA)).verified_volume).toBeNull();
    for (const uid of [investorA, alpha]) {
      expect(await as(db, uid, "select * from monitoring_reports")).toHaveLength(0);
      expect(await as(db, uid, "select * from evidence")).toHaveLength(0);
      expect(await as(db, uid, "select * from storage.objects")).toHaveLength(0);
    }
  });
  it("publishing updates both parties and raises the 20% shortfall alert once", async () => {
    await as(db, staff, "select publish_report($1)", [rid]);
    await db.query("select private.evaluate_risks($1)", [tx.ALPHA]);
    for (const uid of [investorA, alpha]) {
      expect(Number((await perf(uid, tx.ALPHA)).shortfall_pct)).toBe(20);
      const alerts = await as<{ rule: string; severity: string }>(db, uid, "select * from alerts where status='open'");
      expect(alerts).toMatchObject([{ rule: "procurement_shortfall", severity: "high" }]);
      expect(await as(db, uid, "select * from storage.objects")).toHaveLength(1);
    }
    expect(await as(db, investorB, "select * from storage.objects")).toHaveLength(0);
  });
  it("locks published content, even for the table owner", async () => {
    await expect(db.query("update monitoring_reports set findings='changed after publishing' where id=$1", [rid])).rejects.toThrow(/locked/);
    await expect(as(db, staff, "delete from evidence where report_id=$1", [rid])).rejects.toThrow(/draft/);
  });
  it("an amendment counts only once published, then resolves the alert", async () => {
    const nid = (await one<{ amend_report: string }>(staff, "select amend_report($1,'Late delivery counted')", [rid])).amend_report;
    await as(db, staff, "select save_report($1,$2,$3::jsonb)", [nid, tx.ALPHA, report(95)]);
    expect(Number((await perf(investorA, tx.ALPHA)).verified_volume)).toBe(80);
    await as(db, staff, "select verify_report($1)", [nid]);
    await as(db, staff, "select publish_report($1)", [nid]);
    expect(Number((await perf(investorA, tx.ALPHA)).verified_volume)).toBe(95);
    expect(await as(db, investorA, "select * from alerts where status='open'")).toHaveLength(0);
    expect(await as(db, investorA, "select * from monitoring_reports")).toHaveLength(2);
  });
});

describe("separation", () => {
  const refs = async (uid: string) => (await as<{ reference: string }>(db, uid, "select reference from transactions order by 1")).map((r) => r.reference);
  it("shows each party only its own transactions", async () => {
    expect(await refs(investorA)).toEqual(["ALPHA", "HORIZON"]);
    expect(await refs(investorB)).toEqual(["MERIDIAN"]);
    expect(await refs(alpha)).toEqual(["ALPHA"]);
    expect(await refs(meridian)).toEqual(["MERIDIAN"]);
  });
  it("tells an investee who has access, and nothing about other organisations", async () => {
    const names = await as<{ name: string }>(db, alpha, "select name from organisations order by 1");
    expect(names.map((n) => n.name)).toEqual(["Alpha Commodities", "Investor A"]);
  });
  it.each([
    ["investor", investorA], ["investee", alpha],
  ])("gives the %s no way to write", async (_role, uid) => {
    for (const sql of [
      `update investments set access_ended_at=now()`, `delete from investments`, `update transactions set title='mine now'`,
      `insert into repayments (investment_id,amount,paid_on,payment_ref) select id,1,current_date,'X' from investments`,
      `insert into recommendations (transaction_id,title,body,action_owner) select id,'Title','Body text','investee' from transactions`,
      `select publish_report(id) from monitoring_reports`, `select end_investor_access(id) from investments`, `select evaluate_all_risks()`,
    ]) await expect(as(db, uid, sql), sql).rejects.toThrow();
    expect(await as(db, uid, "select * from audit_events")).toHaveLength(0);
  });
  it("holds Prudent to the contract when ending access", async () => {
    const inv = await one<{ id: string }>(staff, "select id from investments where transaction_id=$1", [tx.ALPHA]);
    await expect(as(db, staff, "select end_investor_access($1)", [inv.id])).rejects.toThrow(/contractual/);
  });
  it("records who did what, and staff cannot rewrite it", async () => {
    const events = await as<{ actor_name: string }>(db, staff, "select * from audit_events where entity='monitoring_reports'");
    expect(events.length).toBeGreaterThan(4);
    expect(new Set(events.map((e) => e.actor_name))).toEqual(new Set(["Staff"]));
    await expect(as(db, staff, "delete from audit_events")).rejects.toThrow(/permission denied/);
  });
});

describe("market prices", () => {
  const quote = (slug: string, price: number, extra = "") => db.exec(`insert into price_quotes
    (commodity_id,source,source_url,instrument,price,currency,unit,fx_rate,price_ngn_tonne,as_of,max_age_days,is_proxy,simulated)
    select id,'Test ${price}','https://example.com','Spot',${price},'NGN','tonne',1,${price},now(),7,${extra || "false,false"} from commodities where slug='${slug}'`);
  const open = () => as<{ rule: string }>(db, staff, "select rule from alerts where status='open' and transaction_id=$1", [tx.HORIZON]);
  it("ignores simulated prices, and alerts on a real adverse move", async () => {
    await quote("soybeans", 900_000, "false,true");
    await db.query("select evaluate_all_risks()");
    expect(await open()).toHaveLength(0);
    await quote("soybeans", 950_000);
    await db.query("select evaluate_all_risks()");
    expect(await open()).toMatchObject([{ rule: "price_adverse" }]);
  });
  it("gives no market margin from a proxy price", async () => {
    await quote("lithium", 17_000_000, "true,false");
    expect((await perf(investorB, tx.MERIDIAN)).market_margin).toBeNull();
  });
});

describe("volume targets and new milestones", () => {
  const targets = (list: [number, number][]) => JSON.stringify(list.map(([d, volume]) => ({ due_date: day(d), volume })));
  const set = (list: [number, number][]) => as(db, staff, "select set_volume_targets($1,$2::jsonb)", [tx.MERIDIAN, targets(list)]);
  const alerts = () => as<{ rule: string; detail: string }>(db, investorB, "select rule, detail from alerts where status='open'");
  async function publish(volume: number) {
    const { save_report: rid } = await one<{ save_report: string }>(staff, "select save_report(null,$1,$2::jsonb)", [tx.MERIDIAN, report(volume)]);
    await as(db, staff, "select verify_report($1)", [rid]);
    await as(db, staff, "select publish_report($1)", [rid]);
  }
  it("does not raise a shortfall before the first target is due", async () => {
    await set([[10, 40], [40, 100]]);
    await publish(30);
    expect(await perf(investorB, tx.MERIDIAN)).toMatchObject({ planned_volume: null, shortfall_pct: null });
    expect(await alerts()).toHaveLength(0);
  });
  it("judges a count against the target due by that date", async () => {
    await set([[-5, 30], [40, 100]]);
    expect(Number((await perf(investorB, tx.MERIDIAN)).shortfall_pct)).toBe(0);
    expect(await alerts()).toHaveLength(0);
    await set([[-5, 40], [40, 100]]);
    expect(Number((await perf(investorB, tx.MERIDIAN)).shortfall_pct)).toBe(25);
    expect(await alerts()).toMatchObject([{ rule: "procurement_shortfall", detail: expect.stringContaining("against 40 expected by") }]);
  });
  it("falls back to the full volume without targets", async () => {
    await set([]);
    expect(Number((await perf(investorB, tx.MERIDIAN)).shortfall_pct)).toBe(70);
  });
  it("rejects targets that fall, exceed the plan or sit outside the dates", async () => {
    await expect(set([[1, 50], [2, 50]])).rejects.toThrow(/higher than the one before/);
    await expect(set([[1, 101]])).rejects.toThrow(/not exceed/);
    await expect(set([[90, 50]])).rejects.toThrow(/within the transaction dates/);
  });
  it("flags a milestone added with a past due date at once", async () => {
    await as(db, staff, "select add_milestone($1,'Licence renewed',$2)", [tx.MERIDIAN, day(-2)]);
    expect((await alerts()).map((a) => a.rule)).toContain("milestone_overdue");
  });
  it("lets clients read targets but not change them, or add milestones", async () => {
    await set([[10, 40]]);
    expect(await as(db, investorB, "select * from volume_targets")).toHaveLength(1);
    expect(await as(db, investorA, "select * from volume_targets")).toHaveLength(0);
    for (const sql of [`select set_volume_targets('${tx.MERIDIAN}','[]')`, `select add_milestone('${tx.MERIDIAN}','Mine now',current_date)`, "delete from volume_targets"])
      await expect(as(db, investorB, sql), sql).rejects.toThrow();
  });
});

describe("dates follow Nigerian time", () => {
  it("agrees with the app on today's date", async () => {
    expect((await db.query<{ d: string }>("select private.today()::text d")).rows[0].d).toBe(today());
  });
  it("accepts today in Lagos and rejects tomorrow", async () => {
    const dated = (d: string) => as(db, staff, "select save_report(null,$1,$2::jsonb)", [tx.HORIZON, JSON.stringify({ ...JSON.parse(report(1)), monitoring_date: d })]);
    const tomorrow = new Date(new Date(today()).getTime() + 86_400_000).toISOString().slice(0, 10);
    await expect(dated(today())).resolves.toHaveLength(1);
    await expect(dated(tomorrow)).rejects.toThrow(/future/);
  });
  it("leaves no date rule on the server's clock", async () => {
    const { rows } = await db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','private') and prosrc like '%current_date%' and not coalesce(proconfig::text, '') like '%Lagos%'`);
    expect(rows).toEqual([]);
  });
});

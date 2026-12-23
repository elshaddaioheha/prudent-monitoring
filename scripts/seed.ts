import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { DEMO_ACCOUNTS } from "../src/lib/demo-accounts";
import { refreshPrices } from "../src/lib/market/refresh";
import { env } from "./env";

/**
 * Resets the database to the assessment's sample data.
 * Transactions, reports and repayments go through the same functions the app uses,
 * signed in as Prudent staff, so exposure and alerts are calculated and never inserted.
 */
const DEMO_DOMAIN = "@prudent-demo.test";
const url = env("NEXT_PUBLIC_SUPABASE_URL"), key = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), password = env("SEED_PASSWORD");
const admin = createClient(url, env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function ok<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<T>;
}

function pdf(title: string, lines: string[]): Buffer {
  const text = ["BT /F1 16 Tf 60 770 Td 24 TL", `(${title}) Tj T* /F1 11 Tf 18 TL`, ...lines.map((l) => `(${l}) Tj T*`), "ET"].join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

async function reset() {
  const sql = postgres(env("DATABASE_URL"), { max: 1, onnotice: () => {} });
  try {
    const [{ n }] = await sql`select count(*)::int n from auth.users where email not like ${"%" + DEMO_DOMAIN}`;
    if (n > 0) throw new Error(`Refusing to reset: ${n} account(s) are not demo accounts, so this may not be a demo database.`);
    const files = (await sql`select name from storage.objects where bucket_id = 'evidence'`).map((r) => r.name as string);
    if (files.length) ok(await admin.storage.from("evidence").remove(files));
    await sql`truncate public.organisations, public.profiles, public.transactions, public.price_quotes, public.price_source_status, public.audit_events cascade`;
  } finally {
    await sql.end();
  }
}

async function signIn(email: string): Promise<SupabaseClient> {
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Could not sign in as ${email}: ${error.message}`);
  return client;
}

async function main() {
  if (password.length < 12) throw new Error("SEED_PASSWORD must be at least 12 characters.");
  await reset();

  const client = (kind: string, name: string, sector: string, contact_name: string, registration_no: string, address: string) =>
    ({ kind, name, sector, contact_name, registration_no, address, contact_email: `${name.toLowerCase().replace(/\W+/g, ".")}@example.com` });
  const orgs = ok(await admin.from("organisations").insert([
    client("investor", "Investor A", "Private credit", "Ngozi Adeyemi", "DEMO-1001", "Lagos"),
    client("investor", "Investor B", "Impact fund", "Daniel Osei", "DEMO-1002", "Abuja"),
    client("investee", "Alpha Commodities", "Agriculture", "Sani Ibrahim", "DEMO-2001", "Kano"),
    client("investee", "Horizon Trading", "Commodities trading", "Bisi Lawal", "DEMO-2002", "Kaduna"),
    client("investee", "Meridian Minerals", "Mining", "Peter Audu", "DEMO-2003", "Nasarawa"),
  ]).select("id, name"));
  const org = Object.fromEntries(orgs.map((o) => [o.name, o.id]));

  const listed = await admin.auth.admin.listUsers({ perPage: 200 });
  if (listed.error) throw new Error(listed.error.message);
  const profiles = [];
  for (const a of DEMO_ACCOUNTS) {
    const existing = listed.data.users.find((u) => u.email === a.email);
    const saved = existing
      ? await admin.auth.admin.updateUserById(existing.id, { password })
      : await admin.auth.admin.createUser({ email: a.email, password, email_confirm: true });
    if (saved.error) throw new Error(saved.error.message);
    profiles.push({ id: saved.data.user.id, full_name: a.name.split(",")[0], role: a.role, organisation_id: a.organisation ? org[a.organisation] : null });
  }
  ok(await admin.from("profiles").insert(profiles).select("id"));

  const commodity = Object.fromEntries(ok(await admin.from("commodities").select("id, slug")).map((c) => [c.slug, c.id]));
  const analyst = await signIn("analyst@prudent-demo.test"), reviewer = await signIn("reviewer@prudent-demo.test");

  type Plan = {
    reference: string; title: string; investee: string; investor: string; slug: string; activity: string; volume: number; buy: number; sell: number; capital: number;
    schedule: [number, number][]; milestones: [string, number][]; repaid: [number, number, string][]; targets?: [number, number][];
  };
  async function create(p: Plan) {
    const tid = ok(await analyst.rpc("create_transaction", { d: {
      reference: p.reference, title: p.title, investee_id: org[p.investee], commodity_id: commodity[p.slug], activity: p.activity, start_date: day(-60), end_date: day(100),
      expected_volume: p.volume, procurement_price: p.buy, projected_sale_price: p.sell, deviation_threshold_pct: 10, price_threshold_pct: 10,
      investment: { investor_id: org[p.investor], capital_deployed: p.capital, agreement_ref: p.reference.replace("PM", "IA"), obligations_end: day(130), schedule: p.schedule.map(([d, amount]) => ({ due_date: day(d), amount })) },
      volume_targets: (p.targets ?? []).map(([d, volume]) => ({ due_date: day(d), volume })),
      milestones: p.milestones.map(([title, d]) => ({ title, due_date: day(d) })),
    } })) as string;
    const [investment] = ok(await analyst.from("investments").select("id").eq("transaction_id", tid));
    for (const [amount, d, payment_ref] of p.repaid) ok(await analyst.rpc("record_repayment", { iid: investment.id, amount, paid_on: day(d), payment_ref }));
    const milestones = ok(await analyst.from("milestones").select("id, title").eq("transaction_id", tid));
    return { tid, milestone: (title: string) => milestones.find((m) => m.title === title)!.id as string };
  }
  async function report(tid: string, d: Record<string, unknown>, evidence: { kind: string; name: string; lines: string[] }[], publish: boolean) {
    const rid = ok(await analyst.rpc("save_report", { rid: null, tid, d })) as string;
    for (const e of evidence) {
      const body = pdf(e.name.replace(/\.pdf$/, ""), ["Fictional document for demonstration only.", ...e.lines]);
      const storage_path = `${rid}/${e.name.replace(/\W+/g, "_")}.pdf`;
      ok(await analyst.storage.from("evidence").upload(storage_path, body, { contentType: "application/pdf" }));
      const { error } = await analyst.from("evidence").insert({ report_id: rid, kind: e.kind, file_name: e.name, storage_path, mime_type: "application/pdf", size_bytes: body.length });
      if (error) throw new Error(error.message);
    }
    if (!publish) return;
    for (const fn of ["verify_report", "publish_report"]) {
      const { error } = await reviewer.rpc(fn, { rid });
      if (error) throw new Error(error.message);
    }
  }

  const alpha = await create({
    reference: "PM-2026-001", title: "Sesame procurement, Kano", investee: "Alpha Commodities", investor: "Investor A", slug: "sesame", activity: "Buy, clean and sell natural sesame",
    volume: 100, buy: 1_000_000, sell: 1_450_000, capital: 100_000_000, schedule: [[-15, 20_000_000], [45, 40_000_000], [90, 40_000_000]],
    milestones: [["Supplier contracts signed", -45], ["Procurement completed", 10], ["Cleaning and bagging", 35], ["Delivery to buyer", 75]], repaid: [[20_000_000, -16, "ALPHA-TRF-001"]],
  });
  const horizon = await create({
    reference: "PM-2026-002", title: "Soybean aggregation, Kaduna", investee: "Horizon Trading", investor: "Investor A", slug: "soybeans", activity: "Aggregate soybeans from farmer groups and sell to processors",
    volume: 80, buy: 600_000, sell: 720_000, capital: 50_000_000, schedule: [[60, 25_000_000], [95, 25_000_000]],
    milestones: [["Farmer groups contracted", 12], ["Aggregation completed", 40], ["Sale to processor", 80]], repaid: [], targets: [[-2, 30], [20, 55], [40, 80]],
  });
  const meridian = await create({
    reference: "PM-2026-003", title: "Lithium ore purchase, Nasarawa", investee: "Meridian Minerals", investor: "Investor B", slug: "lithium", activity: "Buy, assay and sell lithium ore",
    volume: 100, buy: 580_000, sell: 760_000, capital: 60_000_000, schedule: [[-20, 10_000_000], [40, 25_000_000], [85, 25_000_000]],
    milestones: [["Site and licence checks", -40], ["Ore purchased and assayed", 5], ["Sale completed", 70]], repaid: [[10_000_000, -21, "MERID-TRF-001"]],
  });

  await report(alpha.tid, {
    title: "Warehouse stock count, Kano", monitoring_date: day(-3), verified_volume: 80, milestone_ids: [alpha.milestone("Supplier contracts signed")],
    findings: "Prudent counted and weighed the sesame stock at the Kano warehouse. 80 tonnes were present and matched the supplier receipts.\nTwo suppliers have not delivered the remaining 20 tonnes.",
    observations: "Storage was dry and bags were raised on pallets.",
  }, [{ kind: "inspection_report", name: "Kano stock count.pdf", lines: ["Total weighed: 80 tonnes", "Expected: 100 tonnes"] }, { kind: "document", name: "Supplier receipts summary.pdf", lines: ["Receipts matched to stock: 80 tonnes"] }], true);
  await report(meridian.tid, {
    title: "Ore purchase and assay visit", monitoring_date: day(-5), verified_volume: 97, milestone_ids: [meridian.milestone("Site and licence checks"), meridian.milestone("Ore purchased and assayed")],
    findings: "97 tonnes of ore were weighed at the site. Samples were taken in the presence of Prudent's inspector and sent for assay.", observations: null,
  }, [{ kind: "inspection_report", name: "Nasarawa site inspection.pdf", lines: ["Total weighed: 97 tonnes"] }], true);
  await report(horizon.tid, {
    title: "First aggregation visit (draft)", monitoring_date: day(-1), verified_volume: 30, milestone_ids: [],
    findings: "Initial count at two collection points. Weighbridge tickets are still to be checked.", observations: null,
  }, [], false);

  const [alert] = ok(await analyst.from("alerts").select("id").eq("transaction_id", alpha.tid).eq("rule", "procurement_shortfall"));
  if (!alert) throw new Error("The procurement alert was not generated.");
  const { data: { user } } = await analyst.auth.getUser();
  const { error } = await analyst.from("recommendations").insert({
    transaction_id: alpha.tid, alert_id: alert.id, created_by: user!.id, action_owner: "investee", due_date: day(14), title: "Replace the two late suppliers",
    body: "Secure 20 tonnes from other approved suppliers, or return the unspent procurement funds. Prudent will verify the new deliveries.",
  });
  if (error) throw new Error(error.message);

  for (const o of await refreshPrices(admin)) console.log(`${o.ok ? "OK  " : "FAIL"} ${o.source}${o.error ? `: ${o.error}` : ""}`);
  console.log("Demo data is ready.");
}
main().catch((e) => { console.error(e.message); process.exit(1); });

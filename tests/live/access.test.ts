import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { env } from "../../scripts/env";

/** Real logins against the seeded Supabase project: what each account can reach through the public API. */
const names = ["analyst", "investor.a", "investor.b", "alpha", "horizon", "meridian"] as const;
const as = {} as Record<(typeof names)[number], SupabaseClient>;
const make = () => createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });

beforeAll(async () => {
  for (const n of names) {
    as[n] = make();
    const { error } = await as[n].auth.signInWithPassword({ email: `${n}@prudent-demo.test`, password: env("SEED_PASSWORD") });
    if (error) throw error;
  }
}, 60_000);

describe("live data separation", () => {
  it.each([
    ["investor.a", ["PM-2026-001", "PM-2026-002"], 130e6], ["investor.b", ["PM-2026-003"], 50e6],
    ["alpha", ["PM-2026-001"], 80e6], ["horizon", ["PM-2026-002"], 50e6], ["meridian", ["PM-2026-003"], 50e6],
  ] as const)("%s sees only its own records", async (who, refs, outstanding) => {
    const { data } = await as[who].from("transactions").select("reference").order("reference");
    expect(data!.map((t) => t.reference)).toEqual(refs);
    const { data: positions } = await as[who].from("investment_positions").select("outstanding");
    expect(positions!.reduce((s, p) => s + p.outstanding, 0)).toBe(outstanding);
  });
  it("hides drafts from the investor and investee", async () => {
    expect((await as.analyst.from("monitoring_reports").select("id").eq("status", "draft")).data).toHaveLength(1);
    for (const who of ["investor.a", "horizon"] as const) expect((await as[who].from("monitoring_reports").select("id").neq("status", "published")).data).toHaveLength(0);
  });
  it("serves evidence files only to the parties", async () => {
    const { data } = await as.alpha.from("evidence").select("storage_path");
    const path = data![0].storage_path;
    expect((await as["investor.a"].storage.from("evidence").download(path)).error).toBeNull();
    for (const who of ["investor.b", "meridian"] as const) expect((await as[who].storage.from("evidence").download(path)).error).not.toBeNull();
  });
  it("refuses every write from clients", async () => {
    for (const who of ["investor.a", "alpha"] as const) {
      expect((await as[who].from("investments").update({ access_ended_at: new Date().toISOString() }).neq("agreement_ref", "")).error).not.toBeNull();
      expect((await as[who].from("milestones").insert({ title: "Injected", due_date: "2027-01-01" })).error).not.toBeNull();
      expect((await as[who].rpc("evaluate_all_risks")).error).not.toBeNull();
      expect((await as[who].storage.from("evidence").upload(`x/${who}.pdf`, new Blob(["x"]), { contentType: "application/pdf" })).error).not.toBeNull();
    }
  });
  it("gives visitors who are not signed in nothing", async () => {
    for (const table of ["transactions", "organisations", "profiles", "price_quotes"]) expect((await make().from(table).select("*")).error).not.toBeNull();
  });
});

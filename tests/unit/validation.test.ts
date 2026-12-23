import { describe, expect, it } from "vitest";
import { repaymentSchema, reportSchema, transactionSchema } from "@/lib/validation";

const id = "00000000-0000-4000-8000-000000000001";
const valid = {
  reference: "PM-1", title: "Sesame trade", investee_id: id, commodity_id: id, activity: "Procurement", start_date: "2026-12-01", end_date: "2027-02-01",
  expected_volume: "100", procurement_price: "1000000", projected_sale_price: "1300000", deviation_threshold_pct: "10", price_threshold_pct: "10",
  investment: { investor_id: id, capital_deployed: "100", agreement_ref: "AG-1", obligations_end: "2027-03-01", schedule: [{ due_date: "2027-02-01", amount: "100" }] },
  milestones: [{ title: "Buy", due_date: "2027-01-01" }],
};
describe("validation", () => {
  it("accepts a complete transaction and converts numbers", () => expect(transactionSchema.parse(valid).expected_volume).toBe(100));
  it("rejects an end date before the start", () => expect(transactionSchema.safeParse({ ...valid, end_date: "2026-01-01" }).success).toBe(false));
  it("rejects a schedule larger than the capital", () =>
    expect(transactionSchema.safeParse({ ...valid, investment: { ...valid.investment, capital_deployed: "99" } }).success).toBe(false));
  it("sorts volume targets and rejects totals that do not rise", () => {
    const a = { due_date: "2027-01-10", volume: "60" }, b = { due_date: "2027-01-01", volume: "30" };
    expect(transactionSchema.parse({ ...valid, volume_targets: [a, b] }).volume_targets.map((t) => t.volume)).toEqual([30, 60]);
    expect(transactionSchema.safeParse({ ...valid, volume_targets: [a, { ...b, volume: "60" }] }).success).toBe(false);
  });
  it("rejects zero and blank repayments", () => {
    for (const amount of ["0", "", "-5"]) expect(repaymentSchema.safeParse({ investment_id: id, amount, paid_on: "2026-12-01", payment_ref: "R1" }).success).toBe(false);
  });
  it("keeps 'volume not measured' distinct from zero tonnes", () => {
    const report = { title: "Visit", monitoring_date: "2026-12-01", findings: "Ten characters at least", milestone_ids: [] };
    expect(reportSchema.parse({ ...report, verified_volume: "" }).verified_volume).toBeNull();
    expect(reportSchema.parse({ ...report, verified_volume: "0" }).verified_volume).toBe(0);
  });
});

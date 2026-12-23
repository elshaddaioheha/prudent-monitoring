import { z } from "zod";

const required = (what: string, max = 160) => z.string().trim().min(2, `Enter ${what}.`).max(max, `Keep this under ${max} characters.`);
const optional = z.string().trim().max(300).transform((s) => s || null).nullish();
const day = (what: string) => z.iso.date(`Choose ${what}.`);
const positive = (what: string) => z.coerce.number(`Enter ${what}.`).positive(`${what.charAt(0).toUpperCase() + what.slice(1)} must be more than zero.`).max(1e15);
const percent = z.coerce.number("Enter a percentage.").min(0, "Use 0 to 100.").max(100, "Use 0 to 100.");
const id = (what: string) => z.guid(`Choose ${what}.`);

export const organisationSchema = z.object({
  kind: z.enum(["investor", "investee"]), name: required("the business name", 120), sector: optional, registration_no: optional, contact_name: optional,
  contact_email: z.union([z.literal("").transform(() => null), z.email("Enter a valid email address.")]).nullish(), address: optional,
});

export const investmentSchema = z.object({
  investor_id: id("an investor"), capital_deployed: positive("capital deployed"), agreement_ref: required("the agreement reference", 80),
  obligations_end: day("when the obligations end"),
  schedule: z.array(z.object({ due_date: day("a due date"), amount: positive("the amount due") })).max(60),
}).refine((v) => v.schedule.reduce((s, x) => s + x.amount, 0) <= v.capital_deployed, { path: ["schedule"], message: "Scheduled repayments add up to more than the capital deployed." });

export const volumeTargetsSchema = z.array(z.object({ due_date: day("a target date"), volume: positive("the target volume") })).max(40)
  .transform((list) => [...list].sort((a, b) => a.due_date.localeCompare(b.due_date)))
  .refine((list) => list.every((x, i) => !i || (x.volume > list[i - 1].volume && x.due_date > list[i - 1].due_date)),
    "Volume targets are totals to date, so each must be later and higher than the one before.");

const terms = {
  title: required("a title").min(3), activity: required("the commercial activity", 300), end_date: day("an end date"),
  expected_volume: positive("expected volume"), procurement_price: positive("procurement price"), projected_sale_price: positive("projected sale price"),
  deviation_threshold_pct: percent, price_threshold_pct: percent,
};
export const transactionSchema = z.object({
  ...terms, reference: required("a reference", 40), investee_id: id("an investee"), commodity_id: id("a commodity"), start_date: day("a start date"),
  investment: investmentSchema, volume_targets: volumeTargetsSchema.default([]),
  milestones: z.array(z.object({ title: required("the milestone"), due_date: day("a due date") })).min(1, "Add at least one milestone.").max(40),
}).refine((v) => v.end_date >= v.start_date, { path: ["end_date"], message: "The end date is before the start date." });
export const transactionUpdateSchema = z.object({ ...terms, status: z.enum(["active", "completed"]) });

export const milestoneSchema = z.object({ title: required("the milestone"), due_date: day("a due date") });
export const repaymentSchema = z.object({
  investment_id: id("an investment"), amount: positive("the amount"), paid_on: day("the payment date"), payment_ref: required("the payment reference", 80),
});
export const reportSchema = z.object({
  title: required("a title").min(3), monitoring_date: day("the monitoring date"), findings: z.string().trim().min(10, "Describe the findings in at least 10 characters.").max(8000),
  observations: z.string().trim().max(8000).transform((s) => s || null).nullish(),
  verified_volume: z.union([z.literal("").transform(() => null), z.coerce.number("Enter a number of tonnes.").min(0, "Volume cannot be negative.").max(1e10)]).nullable(),
  milestone_ids: z.array(z.guid()),
});
export const amendmentSchema = z.object({ reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(500) });
export const alertSchema = z.object({ title: required("a title"), detail: z.string().trim().min(5, "Describe the risk.").max(2000), severity: z.enum(["medium", "high"]) });
export const recommendationSchema = z.object({
  title: required("a title").min(3), body: z.string().trim().min(5, "Describe the recommended action.").max(4000), action_owner: z.enum(["investee", "investor", "prudent"]),
  alert_id: z.union([z.literal("").transform(() => null), z.guid()]).nullish(), due_date: z.union([z.literal("").transform(() => null), z.iso.date()]).nullish(),
});
export const manualPriceSchema = z.object({ commodity: id("a commodity"), price: positive("the price"), source: required("who gave the quote", 80), as_of: day("the quote date") });

export const EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
export const EVIDENCE_MAX = 10 * 1024 * 1024;
export const evidenceSchema = z.object({
  kind: z.enum(["document", "photograph", "inspection_report"]), file_name: z.string().min(1).max(255), storage_path: z.string().min(1).max(400),
  mime_type: z.enum(EVIDENCE_TYPES), size_bytes: z.number().int().positive().max(EVIDENCE_MAX),
});

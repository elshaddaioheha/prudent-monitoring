"use server";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireRole } from "@/lib/auth";
import { refreshPrices } from "@/lib/market/refresh";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import * as v from "@/lib/validation";

type Db = Awaited<ReturnType<typeof createClient>>;
type DbResult = { data?: unknown; error: { code?: string; message: string } | null };

/** Role check, validation, database call and error wording in one place for every change. */
async function change<S extends z.ZodType>(
  schema: S, input: unknown, run: (db: Db, value: z.output<S>) => PromiseLike<DbResult>, message: string, redirectTo?: (data: unknown) => string,
): Promise<ActionResult> {
  await requireRole("prudent");
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]).reverse());
    return { ok: false, message: parsed.error.issues[0].message, fields };
  }
  const { data, error } = await run(await createClient(), parsed.data);
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true, message, redirectTo: redirectTo?.(data) };
}

function failure(error: { code?: string; message: string }): ActionResult {
  // P0001 is a rule raised by our own database functions, already worded for people.
  if (error.code === "P0001") return { ok: false, message: error.message };
  if (error.code === "23505") return { ok: false, message: "That reference or name is already in use." };
  if (error.code === "42501") return { ok: false, message: "Your account is not allowed to do this." };
  console.error("[action]", error);
  return { ok: false, message: "The change was not saved. Check the values and try again." };
}
async function rpc(name: string, args: Record<string, unknown>, message: string, redirectTo?: string): Promise<ActionResult> {
  await requireRole("prudent");
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true, message, redirectTo };
}
const fields = (f: FormData) => Object.fromEntries(f);

export async function saveOrganisation(id: string | null, form: FormData) {
  return change(v.organisationSchema, fields(form), (db, d) =>
    id ? db.from("organisations").update(d).eq("id", id).select("id").single() : db.from("organisations").insert(d), id ? "Profile updated" : "Profile created");
}
export async function createTransaction(input: unknown) {
  return change(v.transactionSchema, input, (db, d) => db.rpc("create_transaction", { d }), "Transaction created", (id) => `/prudent/transactions/${id}`);
}
export async function updateTransaction(tid: string, form: FormData) {
  return change(v.transactionUpdateSchema, fields(form), (db, d) => db.rpc("update_transaction", { tid, d }), "Transaction updated");
}
export async function assignInvestor(tid: string, form: FormData) {
  const f = fields(form);
  return change(v.investmentSchema, { ...f, schedule: [{ due_date: f.due_date, amount: f.capital_deployed }] },
    (db, d) => db.rpc("assign_investor", { tid, d }), "Investor added");
}
export async function endInvestorAccess(iid: string) {
  return rpc("end_investor_access", { iid }, "Investor access ended");
}
export async function addMilestone(transaction_id: string, form: FormData) {
  return change(v.milestoneSchema, fields(form), (db, d) => db.rpc("add_milestone", { tid: transaction_id, ...d }), "Milestone added");
}
export async function setVolumeTargets(tid: string, form: FormData) {
  const volumes = form.getAll("v_volume"), targets = form.getAll("v_date").map((due_date, i) => ({ due_date, volume: volumes[i] }));
  return change(v.volumeTargetsSchema, targets, (db, d) => db.rpc("set_volume_targets", { tid, targets: d }), "Volume targets saved");
}
export async function recordRepayment(form: FormData) {
  return change(v.repaymentSchema, fields(form), (db, d) =>
    db.rpc("record_repayment", { iid: d.investment_id, amount: d.amount, paid_on: d.paid_on, payment_ref: d.payment_ref }), "Repayment recorded");
}
export async function saveReport(tid: string, rid: string | null, form: FormData) {
  return change(v.reportSchema, { ...fields(form), milestone_ids: form.getAll("milestone_ids") }, (db, d) => db.rpc("save_report", { rid, tid, d }),
    rid ? "Draft saved" : "Draft created. Add evidence, then verify.", rid ? undefined : (id) => `/prudent/transactions/${tid}/reports/${id}`);
}
export async function addEvidence(report_id: string, input: unknown) {
  const viewer = await requireRole("prudent");
  return change(v.evidenceSchema, input, (db, d) => db.from("evidence").insert({ ...d, report_id, uploaded_by: viewer.id }), "Evidence uploaded");
}
export async function removeEvidence(id: string): Promise<ActionResult> {
  await requireRole("prudent");
  const { error } = await (await createClient()).from("evidence").delete().eq("id", id);
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Evidence removed from this draft" };
}
export async function verifyReport(rid: string) {
  return rpc("verify_report", { rid }, "Report verified. It is not visible to clients until published.");
}
export async function returnToDraft(rid: string) {
  return rpc("return_report_to_draft", { rid }, "Returned to draft");
}
export async function publishReport(tid: string, rid: string) {
  return rpc("publish_report", { rid }, "Report published to the investor and investee", `/prudent/transactions/${tid}?tab=reports`);
}
export async function amendReport(tid: string, rid: string, form: FormData) {
  return change(v.amendmentSchema, fields(form), (db, d) => db.rpc("amend_report", { rid, reason: d.reason }), "Amendment started as a draft",
    (id) => `/prudent/transactions/${tid}/reports/${id}`);
}
export async function raiseAlert(tid: string, form: FormData) {
  return change(v.alertSchema, fields(form), (db, d) => db.rpc("raise_alert", { tid, ...d }), "Alert raised");
}
export async function resolveAlert(aid: string) {
  return rpc("resolve_alert", { aid }, "Alert resolved");
}
export async function addRecommendation(transaction_id: string, form: FormData) {
  const viewer = await requireRole("prudent");
  return change(v.recommendationSchema, fields(form), (db, d) => db.from("recommendations").insert({ ...d, transaction_id, created_by: viewer.id }), "Recommendation shared");
}
export async function setRecommendationStatus(id: string, status: "open" | "in_progress" | "done"): Promise<ActionResult> {
  await requireRole("prudent");
  const { error } = await (await createClient()).from("recommendations").update({ status }).eq("id", id);
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Status updated" };
}
export async function recordManualPrice(form: FormData) {
  return change(v.manualPriceSchema, fields(form), (db, d) => db.rpc("record_manual_price", d), "Quote saved");
}
export async function refreshMarket(): Promise<ActionResult> {
  await requireRole("prudent");
  try {
    const failed = (await refreshPrices(createAdminClient())).filter((o) => !o.ok);
    revalidatePath("/", "layout");
    if (!failed.length) return { ok: true, message: "Prices refreshed" };
    return { ok: false, message: `Still showing the last saved price for: ${failed.map((f) => f.source).join(", ")}.` };
  } catch (e) {
    console.error("[prices]", e);
    return { ok: false, message: "Prices could not be refreshed. Saved prices are unchanged." };
  }
}

export type Role = "prudent" | "investor" | "investee";
export type Viewer = { id: string; name: string; role: Role; organisationId: string | null; organisation: string | null };

export type Organisation = {
  id: string; kind: "investor" | "investee"; name: string; sector: string | null; registration_no: string | null;
  contact_name: string | null; contact_email: string | null; address: string | null;
};
export type Commodity = { id: string; slug: string; name: string };
export type Performance = {
  transaction_id: string; expected_volume: number; verified_volume: number | null; verified_on: string | null; shortfall_pct: number | null;
  milestones_total: number; milestones_completed: number; milestones_overdue: number;
  capital_deployed: number; repaid: number; outstanding: number; repayment_overdue: number;
  open_alerts: number; high_alerts: number; margin_volume: number; projected_margin: number; projected_margin_pct: number;
  market_price: number | null; market_margin: number | null; market_margin_pct: number | null; market_vs_projected_pct: number | null;
  planned_volume: number | null;
};
export type Transaction = {
  id: string; reference: string; title: string; investee_id: string; commodity_id: string; activity: string; status: "active" | "completed";
  start_date: string; end_date: string; expected_volume: number; procurement_price: number; projected_sale_price: number;
  deviation_threshold_pct: number; price_threshold_pct: number; created_at: string;
  investee: { name: string }; commodity: { name: string; slug: string };
};
export type TransactionRow = Transaction & { performance: Performance };
export type Position = {
  id: string; transaction_id: string; investor_id: string; agreement_ref: string; obligations_end: string; access_ended_at: string | null;
  capital_deployed: number; repaid: number; outstanding: number; overdue: number;
};
export type ScheduleItem = { id: string; investment_id: string; due_date: string; amount: number };
export type VolumeTarget = { transaction_id: string; due_date: string; volume: number };
export type Repayment = { id: string; investment_id: string; amount: number; paid_on: string; payment_ref: string; created_at: string };
export type Milestone = { id: string; transaction_id: string; title: string; due_date: string; completed_on: string | null; status: "completed" | "overdue" | "pending" };
export type Evidence = { id: string; kind: "document" | "photograph" | "inspection_report"; file_name: string; size_bytes: number; uploaded_at: string };
export type Report = {
  id: string; transaction_id: string; version: number; amends_id: string | null; amendment_reason: string | null; superseded_by: string | null;
  title: string; monitoring_date: string; findings: string; observations: string | null; verified_volume: number | null;
  status: "draft" | "verified" | "published"; created_by: string; created_at: string; verified_by: string | null; verified_at: string | null;
  published_by: string | null; published_at: string | null; evidence: Evidence[]; report_milestones: { milestone_id: string }[];
};
export type Alert = {
  id: string; transaction_id: string; rule: string; severity: "medium" | "high"; title: string; detail: string;
  status: "open" | "resolved"; created_at: string; resolved_at: string | null;
};
export type Recommendation = {
  id: string; transaction_id: string; alert_id: string | null; title: string; body: string; action_owner: Role; due_date: string | null;
  status: "open" | "in_progress" | "done"; created_at: string;
};
export type Quote = {
  id: string; commodity_id: string; source: string; source_url: string; instrument: string; price: number; currency: string; unit: string;
  fx_rate: number; price_ngn_tonne: number; as_of: string; fetched_at: string; max_age_days: number; is_proxy: boolean; simulated: boolean; is_stale?: boolean;
};
export type SourceStatus = { source: string; last_attempt_at: string; last_success_at: string | null; last_error: string | null };
export type AuditEvent = { id: number; transaction_id: string | null; entity: string; action: string; actor_name: string; changes: Record<string, unknown>; at: string };
export type ActionResult = { ok: true; message: string; redirectTo?: string } | { ok: false; message: string; fields?: Record<string, string> };

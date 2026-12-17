import "server-only";

import { getHouseholdPool } from "./household-db";
import { signHouseholdFinancialOperation } from "./household-financial-signing";

export type BudgetRow = Record<string, unknown>;

type BudgetSnapshot = {
  budget: BudgetRow;
  items: BudgetRow[];
  schedule: BudgetRow[];
  actual_links: BudgetRow[];
};

export type BudgetClosureReadiness = {
  monthEnded: boolean;
  eligibleFrom: string;
  periodsClosed: boolean;
  actualsMatched: boolean;
  unmatchedCount: number;
  ready: boolean;
};

export type BudgetWorkspace = {
  budgetMonth: string;
  asOf: string;
  liquidity: number | string;
  templates: BudgetRow[];
  budgets: BudgetRow[];
  categories: BudgetRow[];
  accounts: BudgetRow[];
  liabilities: BudgetRow[];
  snapshot: BudgetSnapshot | null;
  monthlySummary: BudgetRow | null;
  annualSummary: BudgetRow;
  dailyPlan: BudgetRow[];
  performance: BudgetRow[];
  unallocatedActuals: BudgetRow[];
  actualAllocations: BudgetRow[];
  actualMatchingEnabled: boolean;
  closingEnabled: boolean;
  closureReadiness: BudgetClosureReadiness | null;
  closingReportFrozen: boolean;
  closingReportChangedInLedger: boolean;
};

function isRecord(value: unknown): value is BudgetRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, field: string): BudgetRow {
  if (!isRecord(value)) throw new Error("Invalid budget response: " + field);
  return value;
}

function rows(value: unknown, field: string): BudgetRow[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error("Invalid budget response: " + field);
  }
  return value;
}

function amount(value: unknown, field: string): number | string {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === "" ||
    !Number.isFinite(Number(value))
  ) {
    throw new Error("Invalid budget monetary field: " + field);
  }
  return value;
}

export function currentHouseholdBudgetMonth(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit"
  }).formatToParts(new Date());
  const year = parts.find(p => p.type === "year")?.value;
  const month = parts.find(p => p.type === "month")?.value;
  if (!year || !month) throw new Error("Invalid calendar date");
  return year + "-" + month;
}

export function validHouseholdBudgetMonth(value: unknown): value is string {
  return typeof value === "string" && /^(?:20[0-9]{2}|2100)-(0[1-9]|1[0-2])$/.test(value);
}

// Read-only application service. The existing signer authenticates the
// general manager, signs the exact payload, and uses a one-time request.
export async function getHouseholdBudgetWorkspace(month: string): Promise<BudgetWorkspace> {
  if (!validHouseholdBudgetMonth(month)) throw new Error("Invalid budget month");

  const budgetMonth = month + "-01";
  const signed = await signHouseholdFinancialOperation("get_budget_workspace", {
    budget_month: budgetMonth
  });

  const response = await getHouseholdPool().query(
    "SELECT household.get_budget_workspace($1,$2,$3,$4,$5,$6) AS result",
    [
      signed.requestId,
      signed.actorId,
      signed.payload,
      signed.issuedAt,
      signed.expiresAt,
      signed.signature
    ]
  );

  if (response.rows.length !== 1) throw new Error("Invalid budget response");
  const data = record(response.rows[0]?.result, "result");

  if (data.success !== true || data.budget_month !== budgetMonth ||
      typeof data.as_of !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.as_of)) {
    throw new Error("Invalid budget workspace identity");
  }

  const budgets = rows(data.budgets, "budgets");
  const snapshotData = data.snapshot === null ? null : record(data.snapshot, "snapshot");
  const snapshot = snapshotData === null ? null : {
    budget: record(snapshotData.budget, "snapshot.budget"),
    items: rows(snapshotData.items, "snapshot.items"),
    schedule: rows(snapshotData.schedule, "snapshot.schedule"),
    actual_links: rows(snapshotData.actual_links, "snapshot.actual_links")
  };
  const monthlySummary = data.monthly_summary === null ? null : record(data.monthly_summary, "monthly_summary");
  const annualSummary = record(data.annual_summary, "annual_summary");

  if (Boolean(snapshot) !== Boolean(monthlySummary)) {
    throw new Error("Inconsistent budget data");
  }
  const selected = budgets.filter(b => b.budget_month === budgetMonth);
  if (selected.length > 1 || Boolean(selected.length) !== Boolean(snapshot) ||
      (snapshot && (snapshot.budget.id !== selected[0]?.id ||
        snapshot.budget.budget_month !== budgetMonth ||
        monthlySummary?.budget_id !== snapshot.budget.id ||
        monthlySummary?.month !== budgetMonth))) {
    throw new Error("Inconsistent selected budget");
  }
  if (Number(annualSummary.year) !== Number(month.slice(0, 4))) {
    throw new Error("Inconsistent annual budget year");
  }

  const actualAllocations = rows(data.actual_allocations, "actual_allocations");
  if (typeof data.actual_matching_enabled !== "boolean") {
    throw new Error("Missing budget matching permission state");
  }
  if (actualAllocations.length !== (snapshot?.actual_links.length ?? 0) ||
      actualAllocations.some(a => !snapshot?.actual_links.some(l => l.id === a.allocation_id && l.budget_item_id === a.budget_item_id && l.transaction_entry_id === a.transaction_entry_id))) {
    throw new Error("Inconsistent budget allocations");
  }

  const closingEnabled = data.closing_enabled === true;
  let closureReadiness: BudgetClosureReadiness | null = null;
  if (closingEnabled && snapshot?.budget.status === "approved") {
    const r = record(data.closure_readiness, "closure_readiness");
    if (r.budget_id !== snapshot.budget.id ||
        typeof r.month_ended !== "boolean" ||
        typeof r.periods_closed !== "boolean" ||
        typeof r.actuals_matched !== "boolean" ||
        typeof r.ready !== "boolean" ||
        typeof r.eligible_from !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.eligible_from) ||
        typeof r.unmatched_count !== "number" ||
        !Number.isSafeInteger(r.unmatched_count) || r.unmatched_count < 0 ||
        r.actuals_matched !== (r.unmatched_count === 0) ||
        r.ready !== (r.month_ended && r.periods_closed && r.actuals_matched)) {
      throw new Error("Invalid budget closing readiness");
    }
    closureReadiness = {
      monthEnded: r.month_ended,
      eligibleFrom: r.eligible_from,
      periodsClosed: r.periods_closed,
      actualsMatched: r.actuals_matched,
      unmatchedCount: r.unmatched_count,
      ready: r.ready
    };
  }
  if (snapshot?.budget.status === "closed" &&
      (data.closing_report_frozen !== true || typeof data.closing_report_changed_in_ledger !== "boolean")) {
    throw new Error("Missing protected budget closing report");
  }

  return {
    budgetMonth,
    asOf: data.as_of,
    liquidity: amount(data.recorded_liquidity, "recorded_liquidity"),
    templates: rows(data.templates, "templates"),
    budgets,
    categories: rows(data.categories, "categories"),
    accounts: rows(data.accounts, "accounts"),
    liabilities: rows(data.liabilities, "liabilities"),
    snapshot,
    monthlySummary,
    annualSummary,
    dailyPlan: rows(data.daily_plan, "daily_plan"),
    performance: rows(data.performance, "performance"),
    unallocatedActuals: rows(data.unallocated_actuals, "unallocated_actuals"),
    actualAllocations,
    actualMatchingEnabled: data.actual_matching_enabled,
    closingEnabled,
    closureReadiness,
    closingReportFrozen: data.closing_report_frozen === true,
    closingReportChangedInLedger: data.closing_report_changed_in_ledger === true
  };
}

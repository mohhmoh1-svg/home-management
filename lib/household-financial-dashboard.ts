import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type MonthlyComparison = {
  month: string;
  income: string;
  expenses: string;
  surplus_or_deficit: string;
};

export type DashboardSummary = {
  success: boolean;
  currency_code: string;
  decimal_places: number;
  scope: string;
  includes_reversals: boolean;
  as_of_date: string;
  current_month: string;
  posted_transactions: number;
  cash_balance: string;
  bank_balance: string;
  total_liquidity: string;
  total_liabilities: string;
  monthly_income: string;
  monthly_expenses: string;
  monthly_surplus_or_deficit: string;
  monthly_comparison: MonthlyComparison[];
};

export type InstallmentAlert = {
  liability_id: string;
  liability_no: string;
  liability_name: string;
  creditor_name: string;
  installment_id: string;
  installment_no: number;
  due_date: string;
  due_status: "overdue" | "due_today" | "upcoming";
  remaining_amount: string;
  reserved_amount: string;
  available_amount: string;
  days_overdue: number;
};

export type InstallmentSummary = {
  success: boolean;
  currency_code: string;
  decimal_places: number;
  as_of_date: string;
  upcoming_days: number;
  active_liabilities: number;
  outstanding_count: number;
  overdue_count: number;
  due_today_count: number;
  upcoming_count: number;
  total_remaining: string;
  overdue_amount: string;
  due_today_amount: string;
  upcoming_amount: string;
  total_reserved: string;
  total_available: string;
  alerts_truncated: boolean;
  alerts: InstallmentAlert[];
};

function validAmount(value: unknown): value is string {
  return typeof value === "string" &&
    /^-?\d+\.\d{3}$/.test(value);
}

function fils(value: string) {
  if (!validAmount(value)) {
    throw new Error("Invalid financial amount");
  }

  return BigInt(value.replace(".", ""));
}

function validCount(value: unknown) {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0;
}

export async function getHouseholdDashboardSummary() {
  await requireHouseholdFinancialAccess();

  const result = await getHouseholdPool().query<{
    financial: DashboardSummary;
    installments: InstallmentSummary;
  }>(`
    SELECT
      household.get_financial_dashboard_summary()
        AS financial,
      household.get_financial_dashboard_installments()
        AS installments
  `);

  const row = result.rows[0];

  if (!row) {
    throw new Error("Dashboard summary unavailable");
  }

  const f = row.financial;
  const i = row.installments;

  if (
    !f || !i ||
    f.success !== true ||
    i.success !== true ||
    f.currency_code !== "BHD" ||
    i.currency_code !== "BHD" ||
    f.decimal_places !== 3 ||
    i.decimal_places !== 3 ||
    f.scope !== "posted_only" ||
    f.includes_reversals !== true ||
    f.as_of_date !== i.as_of_date ||
    !validCount(f.posted_transactions) ||
    !Array.isArray(f.monthly_comparison) ||
    f.monthly_comparison.length !== 12 ||
    !Array.isArray(i.alerts) ||
    i.upcoming_days !== 30 ||
    typeof i.alerts_truncated !== "boolean"
  ) {
    throw new Error("Invalid dashboard summary");
  }

  if (![
    f.cash_balance,
    f.bank_balance,
    f.total_liquidity,
    f.total_liabilities,
    f.monthly_income,
    f.monthly_expenses,
    f.monthly_surplus_or_deficit,
    i.total_remaining,
    i.overdue_amount,
    i.due_today_amount,
    i.upcoming_amount,
    i.total_reserved,
    i.total_available
  ].every(validAmount)) {
    throw new Error("Invalid dashboard amounts");
  }

  if (![
    i.active_liabilities,
    i.outstanding_count,
    i.overdue_count,
    i.due_today_count,
    i.upcoming_count
  ].every(validCount)) {
    throw new Error("Invalid installment counts");
  }

  if (
    fils(f.cash_balance) + fils(f.bank_balance)
      !== fils(f.total_liquidity) ||

    fils(f.monthly_income) - fils(f.monthly_expenses)
      !== fils(f.monthly_surplus_or_deficit) ||

    fils(i.total_reserved) + fils(i.total_available)
      !== fils(i.total_remaining)
  ) {
    throw new Error("Dashboard balance mismatch");
  }

  for (const month of f.monthly_comparison) {
    if (
      !/^\d{4}-\d{2}$/.test(month.month) ||
      ![
        month.income,
        month.expenses,
        month.surplus_or_deficit
      ].every(validAmount) ||
      fils(month.income) - fils(month.expenses)
        !== fils(month.surplus_or_deficit)
    ) {
      throw new Error("Invalid monthly comparison");
    }
  }

  const current = f.monthly_comparison[11];

  if (
    current.month !== f.current_month ||
    current.income !== f.monthly_income ||
    current.expenses !== f.monthly_expenses
  ) {
    throw new Error("Current month mismatch");
  }

  for (const alert of i.alerts) {
    if (
      !["overdue", "due_today", "upcoming"]
        .includes(alert.due_status) ||
      ![
        alert.remaining_amount,
        alert.reserved_amount,
        alert.available_amount
      ].every(validAmount) ||
      fils(alert.reserved_amount) +
        fils(alert.available_amount)
        !== fils(alert.remaining_amount)
    ) {
      throw new Error("Invalid installment alert");
    }
  }

  return row;
}

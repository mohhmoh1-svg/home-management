import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type FinancialReportAccount = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  active: boolean;
  is_system: boolean;
  debit: string;
  credit: string;
  debit_balance: string;
  credit_balance: string;
};

export type FinancialReport = {
  success: boolean;
  currency_code: string;
  decimal_places: number;
  scope: string;
  posted_transactions: number;
  summary: {
    assets: string;
    liabilities: string;
    equity: string;
    net_assets: string;
    income: string;
    expenses: string;
    surplus_or_deficit: string;
    accounting_difference: string;
  };
  trial_balance: {
    total_debit: string;
    total_credit: string;
    debit_balances: string;
    credit_balances: string;
    difference: string;
    is_balanced: boolean;
  };
  accounts: FinancialReportAccount[];
};

export async function getHouseholdFinancialReports() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<{
      report: FinancialReport;
    }>(
      "SELECT household.get_financial_reports() AS report"
    );

  const report = result.rows[0]?.report;

  if (
    !report ||
    report.success !== true ||
    report.currency_code !== "BHD" ||
    report.decimal_places !== 3 ||
    report.scope !== "all_posted_transactions" ||
    !report.summary ||
    !report.trial_balance ||
    !Array.isArray(report.accounts)
  ) {
    throw new Error("Invalid financial report");
  }

  return report;
}
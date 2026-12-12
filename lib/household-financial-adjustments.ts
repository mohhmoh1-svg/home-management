import "server-only";

import { getHouseholdPool } from "./household-db";
import { requireHouseholdFinancialAccess } from "./household-financial-access";

export type AdjustmentEntry = {
  account_id: string;
  category_id: string | null;
  account_code: string;
  account_name: string;
  category_name: string | null;
  debit_amount: string;
  credit_amount: string;
};

export type FinancialAdjustment = {
  id: string;
  transaction_no: string;
  transaction_date: string;
  description: string;
  reference_no: string | null;
  period_name: string;
  status: string;
  entry_count: number;
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  reason: string | null;
  is_reversed: boolean;
  entries: AdjustmentEntry[];
};

export type AdjustmentCategory = {
  id: string;
  account_id: string;
  category_name: string;
  category_type: string;
  active: boolean;
};

export async function listHouseholdAdjustments():
  Promise<FinancialAdjustment[]> {

  await requireHouseholdFinancialAccess();

  const result = await getHouseholdPool().query(
    "SELECT household.list_financial_adjustments() AS data"
  );

  const data = result.rows[0]?.data;

  if (!Array.isArray(data)) {
    throw new Error("Invalid adjustment list");
  }

  return data;
}

export async function listAdjustmentCategories() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<AdjustmentCategory>(
      "SELECT * FROM household.list_financial_categories()"
    );

  return result.rows;
}

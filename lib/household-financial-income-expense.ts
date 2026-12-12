import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type IncomeExpenseType = "income" | "expense";

export type IncomeExpenseEntry = {
  id: string;
  entry_id: string;
  transaction_no: string;
  transaction_date: string;
  transaction_type: IncomeExpenseType;
  period_name: string;
  account_code: string;
  account_name: string;
  category_name: string | null;
  amount: string;
  description: string;
  reference_no: string | null;
  status: string;
  is_reversed: boolean;
};

export async function listHouseholdIncomeExpense(
  type: IncomeExpenseType
) {
  await requireHouseholdFinancialAccess();

  if (type !== "income" && type !== "expense") {
    throw new Error("Invalid financial entry type");
  }

  const result =
    await getHouseholdPool().query<IncomeExpenseEntry>(
      `SELECT
        id,
        entry_id,
        transaction_no,
        transaction_date::text AS transaction_date,
        transaction_type,
        period_name,
        account_code,
        account_name,
        category_name,
        amount::numeric(18,3)::text AS amount,
        description,
        reference_no,
        status,
        is_reversed
      FROM household.list_income_expense_entries($1)
      ORDER BY transaction_date DESC, id, entry_id`,
      [type]
    );

  return result.rows;
}

export type IncomeExpenseDraftDetails = {
  transaction_id: string;
  category_id: string;
  payment_account_id: string;
  payment_method: string | null;
};

export async function listHouseholdIncomeExpenseDraftDetails(
  type: IncomeExpenseType
) {
  await requireHouseholdFinancialAccess();

  if (type !== "income" && type !== "expense") {
    throw new Error("Invalid financial entry type");
  }

  const result =
    await getHouseholdPool().query<IncomeExpenseDraftDetails>(
      "SELECT * FROM household.list_income_expense_draft_details($1)",
      [type]
    );

  return result.rows;
}
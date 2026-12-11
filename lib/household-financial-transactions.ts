import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type FinancialTransaction = {
  id: string;
  transaction_no: string;
  transaction_date: string;
  transaction_type: string;
  period_name: string;
  description: string;
  reference_no: string | null;
  status: string;
  total_debit: string;
  total_credit: string;
  entry_count: string;
  is_balanced: boolean;
  is_reversed: boolean;
  reversal_of_id: string | null;
};

export async function listHouseholdFinancialTransactions() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<FinancialTransaction>(
      `SELECT
        id,
        transaction_no,
        transaction_date::text AS transaction_date,
        transaction_type,
        period_name,
        description,
        reference_no,
        status,
        round(total_debit, 3)::text AS total_debit,
        round(total_credit, 3)::text AS total_credit,
        entry_count::text AS entry_count,
        is_balanced,
        is_reversed,
        reversal_of_id
      FROM household.list_financial_transactions()
      ORDER BY transaction_date DESC, id`
    );

  return result.rows;
}
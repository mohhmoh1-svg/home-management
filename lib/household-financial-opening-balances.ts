import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type OpeningBalance = {
  id: string;
  transaction_no: string;
  transaction_date: string;
  account_code: string;
  account_name: string;
  account_type: string;
  period_name: string;
  amount: string;
  debit_amount: string;
  credit_amount: string;
  description: string;
  status: string;
  is_reversed: boolean;
};

export async function listHouseholdOpeningBalances() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<OpeningBalance>(
      `SELECT
        id,
        transaction_no,
        transaction_date::text AS transaction_date,
        account_code,
        account_name,
        account_type,
        period_name,
        amount::numeric(18,3)::text AS amount,
        debit_amount::numeric(18,3)::text AS debit_amount,
        credit_amount::numeric(18,3)::text AS credit_amount,
        description,
        status,
        is_reversed
      FROM household.list_opening_balances()
      ORDER BY transaction_date DESC, id, account_code`
    );

  return result.rows;
}
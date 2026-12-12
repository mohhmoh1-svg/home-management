import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type FinancialTransfer = {
  id: string;
  transaction_no: string;
  transaction_date: string;
  period_name: string;
  source_account_id: string | null;
  source_account_code: string | null;
  source_account_name: string | null;
  destination_account_id: string | null;
  destination_account_code: string | null;
  destination_account_name: string | null;
  amount: string | null;
  payment_method: string | null;
  description: string;
  reference_no: string | null;
  status: string;
  is_balanced: boolean | null;
  is_reversed: boolean;
};

export async function listHouseholdFinancialTransfers() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<FinancialTransfer>(
      `SELECT
        id,
        transaction_no,
        transaction_date::text,
        period_name,
        source_account_id,
        source_account_code,
        source_account_name,
        destination_account_id,
        destination_account_code,
        destination_account_name,
        round(amount, 3)::text AS amount,
        payment_method,
        description,
        reference_no,
        status,
        is_balanced,
        is_reversed
      FROM household.list_financial_transfers()`
    );

  return result.rows;
}
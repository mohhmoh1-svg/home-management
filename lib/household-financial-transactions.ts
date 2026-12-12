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
  liability_id: string | null;
  liability_name: string | null;
  liability_status: string | null;
  liability_operation: string | null;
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

  const links = await getHouseholdPool().query<{
    transaction_id: string;
    liability_id: string;
    liability_name: string;
    liability_status: string;
    operation_type: string;
  }>(
    "SELECT * FROM household.list_financial_transaction_liability_links()"
  );

  const byTransaction = new Map(
    links.rows.map(link => [link.transaction_id, link])
  );

  return result.rows.map(transaction => {
    const link = byTransaction.get(transaction.id);

    return {
      ...transaction,
      liability_id: link?.liability_id ?? null,
      liability_name: link?.liability_name ?? null,
      liability_status: link?.liability_status ?? null,
      liability_operation: link?.operation_type ?? null
    };
  });
}
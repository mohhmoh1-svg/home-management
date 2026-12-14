import "server-only";

import { getHouseholdPool } from "./household-db";
import { requireHouseholdFinancialAccess } from "./household-financial-access";

export async function listHouseholdLiabilities() {
  await requireHouseholdFinancialAccess();

  const result = await getHouseholdPool().query(
    "SELECT household.list_financial_liabilities() AS data"
  );

  const data = result.rows[0]?.data;

  if (!Array.isArray(data)) {
    throw new Error("Invalid liability list");
  }

  return data;
}

export async function listHouseholdLiabilityInstallments(id: string) {
  await requireHouseholdFinancialAccess();

  const result = await getHouseholdPool().query(
    "SELECT household.list_liability_installments($1::uuid) AS data",
    [id]
  );

  const data = result.rows[0]?.data;

  if (!Array.isArray(data)) {
    throw new Error("Invalid installment list");
  }

  return data;
}

export type LiabilityInstallmentBalance = {
  installment_id: string;
  total_amount: string;
  remaining_amount: string;
  available_amount: string;
  installment_no: number;
  due_date: string;
  principal_amount: string | null;
  interest_amount: string | null;
  fee_amount: string | null;
  paid_principal: string;
  paid_interest: string;
  paid_fees: string;
  reserved_principal: string;
  reserved_interest: string;
  reserved_fees: string;
  available_principal: string | null;
  available_interest: string | null;
  available_fees: string | null;
};

export async function listHouseholdInstallmentBalances(
  id: string
): Promise<LiabilityInstallmentBalance[]> {
  await requireHouseholdFinancialAccess();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new Error("Invalid liability identity");
  }

  const result = await getHouseholdPool().query(
    `SELECT
       b.installment_id,
       t.total_amount::text,
       t.remaining_amount::text,
       t.available_amount::text,
       installment_no,
       due_date::text,
       principal_amount::text,
       interest_amount::text,
       fee_amount::text,
       paid_principal::text,
       paid_interest::text,
       paid_fees::text,
       reserved_principal::text,
       reserved_interest::text,
       reserved_fees::text,
       available_principal::text,
       available_interest::text,
       available_fees::text
     FROM household.get_liability_installment_balances($1::uuid) b
     JOIN household.get_installment_totals($1::uuid) t USING (installment_id)
     ORDER BY installment_no`,
    [id]
  );

  return result.rows;
}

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
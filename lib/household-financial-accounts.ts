import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type FinancialAccount = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  account_subtype: string;
  parent_id: string | null;
  active: boolean;
  is_system: boolean;
};

export async function listHouseholdFinancialAccounts() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<FinancialAccount>(
      "SELECT * FROM household.list_financial_accounts()"
    );

  return result.rows;
}
import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type ActivationAccount = {
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  active: boolean;
  draft_count: number;
  draft_amount: string;
};

export type ActivationStatus = {
  success: boolean;
  financial_execution_enabled: boolean;
  activation_allowed_from: string;
  activation_date_reached: boolean;
  opening_balances_approved: boolean;
  approval_id: string | null;
  opening_date: string | null;
  opening_posting_completed: boolean;
  previously_activated: boolean;
  accounts: ActivationAccount[];
  approved_accounts: {
    account_id: string;
    account_code: string;
    account_name: string;
    amount: string | number;
  }[];
  history: {
    id: string;
    operation: string;
    actor_id: string;
    reason: string;
    applied_at: string;
  }[];
};

export async function getHouseholdActivationStatus():
  Promise<ActivationStatus> {

  await requireHouseholdFinancialAccess();

  const response = await getHouseholdPool().query(
    "SELECT household.get_opening_activation_status() AS result"
  );

  const result = response.rows[0]?.result;

  if (
    response.rows.length !== 1 ||
    result?.success !== true ||
    typeof result.financial_execution_enabled !== "boolean" ||
    typeof result.opening_balances_approved !== "boolean" ||
    typeof result.activation_date_reached !== "boolean" ||
    typeof result.previously_activated !== "boolean" ||
    typeof result.opening_posting_completed !== "boolean" ||
    !Array.isArray(result.accounts) ||
    !Array.isArray(result.approved_accounts) ||
    !Array.isArray(result.history)
  ) {
    throw new Error("Invalid financial activation status");
  }

  return result;
}
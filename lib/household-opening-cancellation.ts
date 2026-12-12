import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";
import {
  getHouseholdActivationStatus
} from "./household-financial-activation";

export function openingCancellationEnabled() {
  return (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    process.env.HOUSEHOLD_OPENING_CANCELLATION_ENABLED === "true"
  );
}

export async function getOpeningCancellationEligibility() {
  await requireHouseholdFinancialAccess();

  const state = await getHouseholdActivationStatus();

  const result = await getHouseholdPool().query(
    `SELECT transaction_id
     FROM household.list_financial_transaction_liability_links()`
  );

  return {
    enabled:
      openingCancellationEnabled() &&
      !state.opening_balances_approved &&
      !state.previously_activated &&
      !state.financial_execution_enabled,

    linkedTransactionIds: new Set<string>(
      result.rows.map(row => String(row.transaction_id))
    )
  };
}
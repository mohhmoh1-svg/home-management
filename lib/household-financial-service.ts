import "server-only";

import { getHouseholdPool } from "./household-db";

import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

import {
  signHouseholdFinancialOperation
} from "./household-financial-signing";

const financialOperations = Object.freeze({
  save_budget_template: "SELECT household.save_budget_template($1,$2,$3,$4,$5,$6) AS result",
  generate_monthly_budget: "SELECT household.generate_monthly_budget($1,$2,$3,$4,$5,$6) AS result",
  save_budget_item: "SELECT household.save_budget_item($1,$2,$3,$4,$5,$6) AS result",
  save_budget_schedule: "SELECT household.save_budget_schedule($1,$2,$3,$4,$5,$6) AS result",
  change_budget_status: "SELECT household.change_budget_status($1,$2,$3,$4,$5,$6) AS result",
  save_budget_actual_allocation: "SELECT household.save_budget_actual_allocation($1,$2,$3,$4,$5,$6) AS result",
  approve_opening_balances:
    "SELECT household.approve_opening_balances($1,$2,$3,$4,$5,$6) AS result",

  revoke_opening_approval:
    "SELECT household.revoke_opening_approval($1,$2,$3,$4,$5,$6) AS result",

  set_financial_execution:
    "SELECT household.set_financial_execution($1,$2,$3,$4,$5,$6) AS result",

  create_adjustment_draft:
    "SELECT household.create_adjustment_draft($1,$2,$3,$4,$5,$6) AS result",

  update_adjustment_draft:
    "SELECT household.update_adjustment_draft($1,$2,$3,$4,$5,$6) AS result",

  create_liability_draft:
    "SELECT household.create_liability_draft($1,$2,$3,$4,$5,$6) AS result",

  update_liability_draft:
    "SELECT household.update_liability_draft($1,$2,$3,$4,$5,$6) AS result",

  set_aggregate_liability_installments:
    "SELECT household.set_aggregate_liability_installments($1,$2,$3,$4,$5,$6) AS result",

  set_liability_installments:
    "SELECT household.set_liability_installments($1,$2,$3,$4,$5,$6) AS result",

  create_liability_payment_draft:
    "SELECT household.create_liability_payment_draft($1,$2,$3,$4,$5,$6) AS result",

  create_liability_recognition_draft:
    "SELECT household.create_liability_recognition_draft($1,$2,$3,$4,$5,$6) AS result",

  create_financial_account:
    "SELECT household.create_financial_account($1,$2,$3,$4,$5,$6) AS result",
  create_financial_category:
    "SELECT household.create_financial_category($1,$2,$3,$4,$5,$6) AS result",
  create_income_expense_draft:
    "SELECT household.create_income_expense_draft($1,$2,$3,$4,$5,$6) AS result",

  update_income_expense_draft:
    "SELECT household.update_income_expense_draft($1,$2,$3,$4,$5,$6) AS result",

  create_transfer_draft:
    "SELECT household.create_transfer_draft($1,$2,$3,$4,$5,$6) AS result",

  update_transfer_draft:
    "SELECT household.update_transfer_draft($1,$2,$3,$4,$5,$6) AS result",

  close_financial_period:
    "SELECT household.close_financial_period($1,$2,$3,$4,$5,$6) AS result",

  reopen_financial_period:
    "SELECT household.reopen_financial_period($1,$2,$3,$4,$5,$6) AS result",

  create_financial_period:
    "SELECT household.create_financial_period($1,$2,$3,$4,$5,$6) AS result",

  create_opening_balance:
    "SELECT household.create_opening_balance($1,$2,$3,$4,$5,$6) AS result",

  update_opening_balance_draft:
    "SELECT household.update_opening_balance_draft($1,$2,$3,$4,$5,$6) AS result",

  post_financial_transaction:
    "SELECT household.post_financial_transaction($1,$2,$3,$4,$5,$6) AS result",

  cancel_opening_liability_draft:
    "SELECT household.cancel_opening_liability_draft($1,$2,$3,$4,$5,$6) AS result",

  cancel_opening_balance_draft:
    "SELECT household.cancel_opening_balance_draft($1,$2,$3,$4,$5,$6) AS result",

  cancel_financial_transaction:
    "SELECT household.cancel_financial_transaction($1,$2,$3,$4,$5,$6) AS result",

  reverse_financial_transaction:
    "SELECT household.reverse_financial_transaction($1,$2,$3,$4,$5,$6) AS result"
});

export type HouseholdFinancialOperation =
  keyof typeof financialOperations;

export async function getHouseholdFinancialReadiness() {
  const identity = await requireHouseholdFinancialAccess();

  const pool = getHouseholdPool();

  const result = await pool.query(
    "SELECT household.get_financial_readiness() AS readiness"
  );

  const readiness = result.rows[0]?.readiness;

  if (
    readiness?.success !== true ||
    readiness?.system !== "household" ||
    readiness?.currency_code !== "BHD" ||
    readiness?.decimal_places !== 3 ||
    typeof readiness?.financial_execution_enabled !== "boolean"
  ) {
    throw new Error("Invalid household financial readiness");
  }

  return {
    actorId: identity.actorId,
    readiness
  };
}

export async function executeHouseholdFinancialOperation(
  operation: HouseholdFinancialOperation,
  payload: Record<string, unknown>
) {
  if (
    !Object.prototype.hasOwnProperty.call(
      financialOperations,
      operation
    )
  ) {
    throw new Error("Unsupported household financial operation");
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    throw new Error("Invalid financial operation payload");
  }

  if (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" &&
    !(operation === "set_financial_execution" &&
      payload.enabled === false)
  ) {
    throw new Error("Household financial operations are disabled");
  }

  const operationEnabled =
    (operation === "save_budget_template" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "generate_monthly_budget" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "save_budget_item" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "save_budget_schedule" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "change_budget_status" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "save_budget_actual_allocation" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true") ||
    (operation === "close_financial_period" &&
     process.env.HOUSEHOLD_PERIOD_CLOSURE_ENABLED === "true") ||
    (operation === "reopen_financial_period" &&
     process.env.HOUSEHOLD_PERIOD_REOPENING_ENABLED === "true") ||
    (operation === "cancel_opening_liability_draft" &&
     process.env.HOUSEHOLD_OPENING_LIABILITY_CANCELLATION_ENABLED === "true") ||
    (operation === "cancel_opening_balance_draft" &&
     process.env.HOUSEHOLD_OPENING_CANCELLATION_ENABLED === "true") ||
    (operation === "approve_opening_balances" &&
     process.env.HOUSEHOLD_OPENING_APPROVAL_ENABLED === "true") ||
    (operation === "revoke_opening_approval" &&
     process.env.HOUSEHOLD_OPENING_REVOCATION_ENABLED === "true") ||
    (operation === "set_financial_execution" &&
     (
       (payload.enabled === true &&
        process.env.HOUSEHOLD_ACTIVATION_ENABLED === "true") ||
       (payload.enabled === false &&
        process.env.HOUSEHOLD_EMERGENCY_STOP_ENABLED === "true")
     )) ||
    (operation === "cancel_financial_transaction" &&
     process.env.HOUSEHOLD_CANCELLATION_ENABLED === "true") ||
    (operation === "reverse_financial_transaction" &&
     process.env.HOUSEHOLD_REVERSAL_ENABLED === "true") ||
    (operation === "create_liability_payment_draft" &&
     process.env.HOUSEHOLD_LIABILITY_PAYMENT_ENABLED === "true") ||
    (operation === "post_financial_transaction" &&
     process.env.HOUSEHOLD_POSTING_ENABLED === "true") ||
    (operation === "create_adjustment_draft" &&
     process.env.HOUSEHOLD_ADJUSTMENT_CREATION_ENABLED === "true") ||
    (operation === "update_adjustment_draft" &&
     process.env.HOUSEHOLD_ADJUSTMENT_UPDATE_ENABLED === "true") ||
    (operation === "create_liability_draft" &&
     process.env.HOUSEHOLD_LIABILITY_CREATION_ENABLED === "true") ||
    (operation === "update_liability_draft" &&
     process.env.HOUSEHOLD_LIABILITY_UPDATE_ENABLED === "true") ||
    (operation === "set_aggregate_liability_installments" &&
     process.env.HOUSEHOLD_LIABILITY_INSTALLMENTS_ENABLED === "true") ||
    (operation === "set_liability_installments" &&
     process.env.HOUSEHOLD_LIABILITY_INSTALLMENTS_ENABLED === "true") ||
    (operation === "create_liability_recognition_draft" &&
     process.env.HOUSEHOLD_LIABILITY_RECOGNITION_ENABLED === "true") ||
    (operation === "create_transfer_draft" &&
     process.env.HOUSEHOLD_TRANSFER_CREATION_ENABLED === "true") ||
    (operation === "update_transfer_draft" &&
     process.env.HOUSEHOLD_TRANSFER_UPDATE_ENABLED === "true") ||
    (operation === "update_income_expense_draft" &&
     process.env.HOUSEHOLD_INCOME_EXPENSE_UPDATE_ENABLED === "true") ||
    (operation === "create_income_expense_draft" &&
     process.env.HOUSEHOLD_INCOME_EXPENSE_CREATION_ENABLED === "true") ||
    (operation === "create_financial_category" &&
     process.env.HOUSEHOLD_CATEGORY_CREATION_ENABLED === "true") ||
    (
      operation === "create_financial_account" &&
      process.env.HOUSEHOLD_ACCOUNT_CREATION_ENABLED === "true"
    ) ||
    (
      operation === "create_financial_period" &&
      process.env.HOUSEHOLD_PERIOD_CREATION_ENABLED === "true"
    ) ||
    (
      operation === "create_opening_balance" &&
      process.env.HOUSEHOLD_OPENING_BALANCE_CREATION_ENABLED === "true"
    );

  if (!operationEnabled && !(operation === "update_opening_balance_draft" && process.env.HOUSEHOLD_OPENING_BALANCE_UPDATE_ENABLED === "true")) {
    throw new Error("Financial operation is not enabled");
  }

  if (
    operation === "close_financial_period" ||
    operation === "reopen_financial_period" ||
    operation === "post_financial_transaction" ||
    operation === "create_liability_payment_draft" ||
    operation === "cancel_financial_transaction" ||
    operation === "reverse_financial_transaction"
  ) {
    const { readiness } =
      await getHouseholdFinancialReadiness();

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());

    if (
      readiness.financial_execution_enabled !== true ||
      today < "2026-12-13"
    ) {
      throw new Error("Financial posting is locked");
    }
  }

  const signed = await signHouseholdFinancialOperation(
    operation,
    payload
  );

  const pool = getHouseholdPool();

  const response = await pool.query(
    financialOperations[operation],
    [
      signed.requestId,
      signed.actorId,
      signed.payload,
      signed.issuedAt,
      signed.expiresAt,
      signed.signature
    ]
  );

  const result = response.rows[0]?.result;

  if (
    response.rows.length !== 1 ||
    result?.success !== true
  ) {
    throw new Error("Invalid household financial operation result");
  }

  return {
    requestId: signed.requestId,
    actorId: signed.actorId,
    operation,
    result
  };
}

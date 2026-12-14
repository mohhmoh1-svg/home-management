"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { getHouseholdPool } from "../../../../lib/household-db";

import {
  executeHouseholdFinancialOperation,
  getHouseholdFinancialReadiness,
  type HouseholdFinancialOperation
} from "../../../../lib/household-financial-service";

import { getHouseholdActivationStatus } from "../../../../lib/household-financial-activation";
import { listHouseholdLiabilities } from "../../../../lib/household-financial-liabilities";

const path = "/dashboard/financial/liabilities";

function value(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

async function run(
  operation: HouseholdFinancialOperation,
  payload: Record<string, unknown>
) {
  await requireHouseholdFinancialAccess();

  let result = "saved";

  try {
    await getHouseholdFinancialReadiness();

    await executeHouseholdFinancialOperation(operation, payload);
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/accounts");
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/opening-balances");

  redirect(path + "?result=" + result);
}

export async function createLiability(form: FormData) {
  await run("create_liability_draft", {
    liability_name: value(form, "liability_name"),
    creditor_name: value(form, "creditor_name"),
    original_amount: value(form, "original_amount"),
    previously_paid_principal:
      value(form, "previously_paid_principal") || "0",
    start_date: value(form, "start_date"),
    repayment_type: value(form, "repayment_type"),
    origin_type: value(form, "origin_type"),
    parent_account_code: value(form, "parent_account_code"),
    notes: value(form, "notes")
  });
}

export async function updateLiability(form: FormData) {
  await run("update_liability_draft", {
    liability_id: value(form, "liability_id"),
    liability_name: value(form, "liability_name"),
    creditor_name: value(form, "creditor_name"),
    notes: value(form, "notes"),
    reason: value(form, "reason")
  });
}

export async function saveInstallments(form: FormData) {
  await requireHouseholdFinancialAccess();

  const mode = value(form, "schedule_type");
  if (!["detailed", "aggregate"].includes(mode)) redirect(path + "?result=invalid");
  const aggregate = mode === "aggregate";
  const raw = value(form, "installments");

  if (raw.length > 100000) {
    redirect(path + "?result=invalid");
  }

  const lines = raw.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (
    lines.length < 1 ||
    lines.length > 600 ||
    lines.some(line => line.split(",").length !== (aggregate ? 2 : 4))
  ) {
    redirect(path + "?result=invalid");
  }

  const installments = lines.map(line => {
    const [
      due_date,
      principal_amount,
      interest_amount,
      fee_amount
    ] = line.split(",").map(v => v.trim());

    if (aggregate) return { due_date, total_amount: principal_amount };
    return {
      due_date,
      principal_amount,
      interest_amount,
      fee_amount
    };
  });

  await run(aggregate ? "set_aggregate_liability_installments" : "set_liability_installments", {
    liability_id: value(form, "liability_id"),
    installments,
    reason: value(form, "reason")
  });
}

export async function recognizeLiability(form: FormData) {
  await run("create_liability_recognition_draft", {
    liability_id: value(form, "liability_id"),
    transaction_date: value(form, "transaction_date"),
    recognition_type: value(form, "recognition_type"),
    counterpart_account_id:
      value(form, "counterpart_account_id") || null,
    category_id: value(form, "category_id") || null
  });
}

export async function initializeFinancingCategory(form: FormData) {
  await requireHouseholdFinancialAccess();

  if (
    process.env.HOUSEHOLD_FINANCING_CATEGORY_ENABLED !== "true" ||
    form.get("confirm") !== "yes"
  ) {
    redirect(path + "?result=locked");
  }

  let result = "category_ready";

  try {
    const { readiness } = await getHouseholdFinancialReadiness();

    if (readiness.financial_execution_enabled !== false) {
      throw new Error("Execution lock required");
    }

    const pool = getHouseholdPool();

    const accounts = (
      await pool.query(
        "SELECT * FROM household.list_financial_accounts()"
      )
    ).rows;

    const account = accounts.find(a =>
      a.account_code === "50018" &&
      a.account_type === "expense" &&
      a.active &&
      !a.is_system
    );

    if (!account ||
        account.account_name !== "فوائد وتكاليف التمويل" ||
        accounts.some(a => a.parent_id === account.id)) {
      throw new Error("Invalid financing account");
    }

    const categories = (
      await pool.query(
        "SELECT * FROM household.list_financial_categories()"
      )
    ).rows;

    const existing = categories.find(c =>
      c.category_code === "50018"
    );

    if (existing) {
      if (
        existing.account_id !== account.id ||
        existing.category_type !== "expense" ||
        existing.category_name !== "فوائد وتكاليف التمويل" ||
        existing.parent_id !== null ||
        !existing.active
      ) {
        throw new Error("Financing category conflict");
      }
    } else {
      await executeHouseholdFinancialOperation(
        "create_financial_category",
        {
          category_code: "50018",
          category_name: "فوائد وتكاليف التمويل",
          category_type: "expense",
          account_id: account.id
        }
      );
    }
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  redirect(path + "?result=" + result);
}

export async function createLiabilityPayment(form: FormData) {
  await requireHouseholdFinancialAccess();

  const liabilityId = value(form, "liability_id");

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(liabilityId)) {
    redirect(path + "?result=invalid");
  }

  let result = "failed";

  try {
    const { readiness } =
      await getHouseholdFinancialReadiness();

    if (
      readiness.financial_execution_enabled !== true ||
      process.env.HOUSEHOLD_LIABILITY_PAYMENT_ENABLED !== "true"
    ) {
      throw new Error("Liability payment locked");
    }

    if (form.get("confirmed") !== "yes") {
      throw new Error("Confirmation required");
    }

    const ids = form.getAll("installment_id").map(String);

    if (
      ids.length < 1 ||
      ids.length > 600 ||
      new Set(ids).size !== ids.length ||
      ids.some(id => !uuidPattern.test(id))
    ) {
      throw new Error("Invalid installments");
    }

    const pattern = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;

    function amount(name: string) {
      const input = value(form, name);

      if (!pattern.test(input)) {
        throw new Error("Invalid amount");
      }

      return input;
    }

    const allocations = ids.map(id => ({
      installment_id: id,
      principal_amount: amount("principal_" + id),
      interest_amount: amount("interest_" + id),
      fee_amount: amount("fee_" + id)
    })).filter(item =>
      /[1-9]/.test(item.principal_amount) ||
      /[1-9]/.test(item.interest_amount) ||
      /[1-9]/.test(item.fee_amount)
    );

    if (!allocations.length) {
      throw new Error("Payment amount required");
    }

    const response = await executeHouseholdFinancialOperation(
      "create_liability_payment_draft",
      {
        liability_id: liabilityId,
        transaction_date: value(form, "transaction_date"),
        payment_account_id: value(form, "payment_account_id"),
        payment_method: value(form, "payment_method"),
        description: value(form, "description") || undefined,
        reference_no: value(form, "reference_no") || null,
        allocations
      }
    );

    if (
      response.result?.posted !== false ||
      response.result?.status !== "draft" ||
      response.result?.balanced !== true
    ) {
      throw new Error("Unexpected payment result");
    }

    result = "payment_saved";

  } catch {
    result = "payment_failed";
  }

  revalidatePath("/dashboard/financial", "layout");

  redirect(
    path + "?id=" + liabilityId + "&result=" + result
  );
}


export async function cancelOpeningLiability(form: FormData) {
  await requireHouseholdFinancialAccess();

  const liabilityId = value(form, "liability_id");
  const transactionId = value(form, "transaction_id");
  const disposition = value(form, "liability_disposition");
  const reason = value(form, "reason");

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (
    !uuidPattern.test(liabilityId) ||
    !uuidPattern.test(transactionId) ||
    !["draft", "cancelled"].includes(disposition) ||
    reason.length < 3 ||
    reason.length > 500 ||
    form.get("confirmed") !== "yes"
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "opening_cancellation_failed";

  try {
    if (
      process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
      process.env.HOUSEHOLD_OPENING_LIABILITY_CANCELLATION_ENABLED !== "true"
    ) {
      throw new Error("Opening liability cancellation locked");
    }

    const [activation, liabilities] = await Promise.all([
      getHouseholdActivationStatus(),
      listHouseholdLiabilities()
    ]);

    if (
      activation.financial_execution_enabled !== false ||
      activation.opening_balances_approved !== false ||
      activation.previously_activated !== false
    ) {
      throw new Error("Opening liability cancellation unavailable");
    }

    const liability = liabilities.find(l => l.id === liabilityId);

    if (
      !liability ||
      liability.status !== "draft" ||
      liability.origin_type !== "opening_balance" ||
      liability.recognition_status !== "draft" ||
      liability.recognition_transaction_id !== transactionId
    ) {
      throw new Error("Invalid opening liability recognition");
    }

    const response = await executeHouseholdFinancialOperation(
      "cancel_opening_liability_draft",
      {
        transaction_id: transactionId,
        liability_disposition: disposition,
        reason,
        confirmed: true
      }
    );

    if (
      response.result?.transaction_id !== transactionId ||
      response.result?.liability_id !== liabilityId ||
      response.result?.status !== "cancelled" ||
      response.result?.liability_disposition !== disposition ||
      response.result?.historical_records_preserved !== true ||
      response.result?.financial_execution_enabled !== false ||
      response.result?.posted !== false
    ) {
      throw new Error("Unexpected cancellation result");
    }

    result = disposition === "draft"
      ? "opening_returned_to_draft"
      : "opening_permanently_cancelled";

  } catch {
    result = "opening_cancellation_failed";
  }

  revalidatePath("/dashboard/financial", "layout");

  redirect(path + "?id=" + liabilityId + "&result=" + result);
}
